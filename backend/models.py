from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    phone = Column(String(32), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)  # farmer | owner | admin
    language_pref = Column(String(10), default="en", nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    farmer_profile = relationship("FarmerProfile", back_populates="user", uselist=False)
    owner_profile = relationship("OwnerProfile", back_populates="user", uselist=False)


class FarmerProfile(Base):
    __tablename__ = "farmer_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    village = Column(String(120), nullable=False)
    town = Column(String(120), nullable=False)
    district = Column(String(80), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    farm_size_acres = Column(Float, default=2.5, nullable=False)
    primary_crops = Column(String(255), default="Paddy", nullable=False)
    soil_type = Column(String(120), default="Alluvial Clay", nullable=False)
    irrigation_source = Column(String(120), default="Canal & Borewell", nullable=False)

    user = relationship("User", back_populates="farmer_profile")


class OwnerProfile(Base):
    __tablename__ = "owner_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    business_name = Column(String(180), nullable=False)
    village = Column(String(120), nullable=False)
    town = Column(String(120), nullable=False)
    district = Column(String(80), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    verification_status = Column(String(20), default="pending", nullable=False)
    rating_avg = Column(Float, default=4.8, nullable=False)
    total_reviews = Column(Integer, default=0, nullable=False)
    years_experience = Column(Integer, default=5, nullable=False)

    user = relationship("User", back_populates="owner_profile")


class EquipmentCategory(Base):
    __tablename__ = "equipment_categories"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(80), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    tamil_name = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)
    icon_key = Column(String(40), nullable=False)


class Equipment(Base):
    __tablename__ = "equipment"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    category_id = Column(Integer, ForeignKey("equipment_categories.id"), nullable=False)
    name = Column(String(180), nullable=False)
    tamil_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    image_url = Column(String(255), nullable=False)
    image_kind = Column(String(40), default="photo", nullable=False)
    price_per_hour = Column(Float, nullable=False)
    price_per_day = Column(Float, nullable=False)
    village = Column(String(120), nullable=False)
    town = Column(String(120), nullable=False)
    district = Column(String(80), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    condition = Column(String(30), nullable=False)
    specifications_json = Column(Text, nullable=False)
    suitable_crops_json = Column(Text, nullable=False)
    suitable_activities_json = Column(Text, nullable=False)
    is_available = Column(Boolean, default=True, nullable=False)
    status = Column(String(20), default="active", nullable=False)
    is_demo = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class EquipmentAvailability(Base):
    __tablename__ = "equipment_availability"
    __table_args__ = (UniqueConstraint("equipment_id", "blocked_date", name="uq_equip_blocked_date"),)

    id = Column(Integer, primary_key=True, index=True)
    equipment_id = Column(Integer, ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False)
    blocked_date = Column(String(20), nullable=False)
    reason = Column(String(200), default="Owner reserved", nullable=False)


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    equipment_id = Column(Integer, ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False)
    farmer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    booking_date = Column(String(20), nullable=False, index=True)
    duration_type = Column(String(10), nullable=False)  # hours | days
    duration_value = Column(Integer, nullable=False)
    total_price = Column(Float, nullable=False)
    notes = Column(Text, default="", nullable=False)
    status = Column(String(20), default="Pending", nullable=False)
    is_simulated = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id", ondelete="CASCADE"), unique=True, nullable=False)
    equipment_id = Column(Integer, ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False)
    farmer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(140), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(40), default="booking", nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class OwnerVerification(Base):
    __tablename__ = "owner_verification"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    document_ref = Column(String(120), nullable=False)
    notes = Column(Text, default="", nullable=False)
    status = Column(String(20), default="pending", nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    equipment_id = Column(Integer, ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False)
    reporter_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reason = Column(String(180), nullable=False)
    details = Column(Text, nullable=False)
    status = Column(String(20), default="open", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
