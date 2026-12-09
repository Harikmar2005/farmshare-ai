export interface SeedBooking {
  eIdx: number;
  fIdx: number;
  oIdx: number;
  date: string;
  type: "hours" | "days";
  val: number;
  price: number;
  notes: string;
  status: string;
}

/** Builds sample bookings relative to the current date for demonstration scenarios. */
export function buildSampleBookings(fmtDate: (offsetDays: number) => string): SeedBooking[] {
  return [
    {
      eIdx: 0,
      fIdx: 0,
      oIdx: 0,
      date: fmtDate(2),
      type: "hours",
      val: 4,
      price: 3000,
      notes: "Need puddling for 3.5 acres Samba paddy",
      status: "Accepted",
    },
    {
      eIdx: 6,
      fIdx: 0,
      oIdx: 0,
      date: fmtDate(6),
      type: "days",
      val: 1,
      price: 5800,
      notes: "8-row transplanter for main block",
      status: "Pending",
    },
    {
      eIdx: 14,
      fIdx: 0,
      oIdx: 0,
      date: fmtDate(-5),
      type: "hours",
      val: 3,
      price: 1950,
      notes: "Foliar micronutrient drone spray",
      status: "Completed",
    },
    {
      eIdx: 18,
      fIdx: 1,
      oIdx: 0,
      date: fmtDate(3),
      type: "hours",
      val: 5,
      price: 9250,
      notes: "Wet field paddy harvest near Lalgudi",
      status: "Pending",
    },
    {
      eIdx: 10,
      fIdx: 3,
      oIdx: 1,
      date: fmtDate(-8),
      type: "days",
      val: 2,
      price: 2900,
      notes: "Solar irrigation trial for coconut grove",
      status: "Completed",
    },
    {
      eIdx: 1,
      fIdx: 3,
      oIdx: 1,
      date: fmtDate(5),
      type: "days",
      val: 1,
      price: 2400,
      notes: "Coconut inter-tilling",
      status: "Accepted",
    },
    {
      eIdx: 7,
      fIdx: 2,
      oIdx: 2,
      date: fmtDate(-3),
      type: "days",
      val: 1,
      price: 3200,
      notes: "Groundnut sowing 4 acres",
      status: "Completed",
    },
    {
      eIdx: 16,
      fIdx: 5,
      oIdx: 4,
      date: fmtDate(4),
      type: "days",
      val: 2,
      price: 2300,
      notes: "Turmeric inter-row weeding",
      status: "Pending",
    },
    {
      eIdx: 2,
      fIdx: 8,
      oIdx: 3,
      date: fmtDate(-12),
      type: "hours",
      val: 4,
      price: 2200,
      notes: "Red soil preparation before monsoon",
      status: "Completed",
    },
    {
      eIdx: 24,
      fIdx: 6,
      oIdx: 1,
      date: fmtDate(7),
      type: "days",
      val: 1,
      price: 2800,
      notes: "Paddy bag transport to procurement center",
      status: "Cancelled",
    },
    {
      eIdx: 26,
      fIdx: 4,
      oIdx: 1,
      date: fmtDate(-2),
      type: "days",
      val: 2,
      price: 1400,
      notes: "Bund clearing before sugarcane harvest",
      status: "Completed",
    },
    {
      eIdx: 12,
      fIdx: 9,
      oIdx: 4,
      date: fmtDate(8),
      type: "days",
      val: 3,
      price: 3600,
      notes: "Rain-gun irrigation for young banana",
      status: "Accepted",
    },
  ];
}
