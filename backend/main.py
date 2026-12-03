"""
FarmShare AI — FastAPI + SQLAlchemy Reference Implementation.

NOTE: The live primary runtime for this application is the modular Express + TypeScript
backend located in `/server/` (mounted by `server.ts` on port 3000).
This FastAPI package (`/backend/`) mirrors the core SQLAlchemy schema and API surface
as a clean reference implementation for teams migrating to Python or PostgreSQL.
"""

import os
import secrets
from datetime import datetime, timedelta
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from .database import Base, engine, get_db
from .models import Booking, Equipment, EquipmentAvailability, EquipmentCategory, FarmerProfile, OwnerProfile, User

Base.metadata.create_all(bind=engine)

app = FastAPI(title="FarmShare AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("APP_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)
EPHEMERAL_SECRET = secrets.token_hex(32)


def get_jwt_secret() -> str:
    env_secret = os.getenv("JWT_SECRET", "").strip()
    return env_secret if len(env_secret) >= 16 else EPHEMERAL_SECRET


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        payload = jwt.decode(credentials.credentials, get_jwt_secret(), algorithms=["HS256"])
        user_id = int(payload["sub"])
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


class RegisterPayload(BaseModel):
    full_name: str = Field(..., min_length=2)
    email: EmailStr
    phone: str
    password: str = Field(..., min_length=6)
    role: str = Field(..., pattern="^(farmer|owner)$")
    district: str = "Thanjavur"


class BookingPayload(BaseModel):
    equipment_id: int
    booking_date: str
    duration_type: str = Field(..., pattern="^(hours|days)$")
    duration_value: int = Field(..., ge=1, le=30)
    notes: str = ""


@app.get("/api/health")
def health():
    return {"ok": True, "service": "FarmShare AI FastAPI"}


@app.post("/api/auth/register")
def register(payload: RegisterPayload, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=pwd_context.hash(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = jwt.encode(
        {"sub": str(user.id), "role": user.role, "exp": datetime.utcnow() + timedelta(days=7)},
        get_jwt_secret(),
        algorithm="HS256",
    )
    return {"token": token, "user_id": user.id, "role": user.role}


@app.get("/api/categories")
def list_categories(db: Session = Depends(get_db)):
    return {"categories": db.query(EquipmentCategory).all()}


@app.get("/api/equipment")
def list_equipment(district: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Equipment).filter(Equipment.status == "active")
    if district and district != "All":
        query = query.filter(Equipment.district == district)
    return {"equipment": query.all()}


@app.post("/api/bookings", status_code=201)
def create_booking(
    payload: BookingPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("farmer", "admin"):
        raise HTTPException(status_code=403, detail="Only farmers can request bookings")

    equip = db.query(Equipment).filter(Equipment.id == payload.equipment_id, Equipment.status == "active").first()
    if not equip:
        raise HTTPException(status_code=404, detail="Equipment not found")

    blocked = (
        db.query(EquipmentAvailability)
        .filter(
            EquipmentAvailability.equipment_id == equip.id,
            EquipmentAvailability.blocked_date == payload.booking_date,
        )
        .first()
    )
    if blocked:
        raise HTTPException(status_code=409, detail=f"Date {payload.booking_date} is blocked")

    overlap = (
        db.query(Booking)
        .filter(
            Booking.equipment_id == equip.id,
            Booking.booking_date == payload.booking_date,
            Booking.status.in_(["Pending", "Accepted"]),
        )
        .first()
    )
    if overlap:
        raise HTTPException(status_code=409, detail="Overlapping booking exists for this date")

    total = (
        equip.price_per_hour * payload.duration_value
        if payload.duration_type == "hours"
        else equip.price_per_day * payload.duration_value
    )
    booking = Booking(
        equipment_id=equip.id,
        farmer_id=current_user.id,
        owner_id=equip.owner_id,
        booking_date=payload.booking_date,
        duration_type=payload.duration_type,
        duration_value=payload.duration_value,
        total_price=total,
        notes=payload.notes,
        status="Pending",
        is_simulated=True,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return {"id": booking.id, "total_price": booking.total_price, "status": booking.status}
