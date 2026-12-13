export type LocationOption = "Cairo" | "Alexandria" | "Giza";
export type ExperienceOption = "Standard" | "Premiere";
export type UserRole = "super_admin" | "staff" | "user";

export type ArtworkTheme =
  | "espionage"
  | "jazz"
  | "academy"
  | "hunger"
  | "goodwill"
  | "sevendogs"
  | "arcane"
  | "mummy"
  | "interstellar"
  | "dune";

export interface MovieItem {
  id: number;
  slug: string;
  title: string;
  duration: string;
  genres: string;
  language: string;
  rating: string;
  year: string;
  synopsis: string;
  imageUrl?: string | null;
  artworkTheme: ArtworkTheme;
  status: "now_showing" | "coming_soon";
  releaseWindow?: string | null;
}

export interface BranchItem {
  id: number;
  name: LocationOption;
  address: string;
}

export interface HallItem {
  id: number;
  branchId: number;
  name: string;
  experienceType: ExperienceOption;
  priceEgp: number;
  seatCapacity: number;
}

export type SnackCategory = "Popcorn & Snacks" | "Beverages" | "Hot Food";

export interface SnackItem {
  id: number;
  slug: string;
  name: string;
  category: SnackCategory;
  priceEgp: number;
}

export interface SeatItem {
  seatId: number;
  seatNumber: string;
  status: "available" | "booked" | "held";
}

export interface BookingRecord {
  bookingId: number;
  bookingCode: string;
  userId: number;
  customerName: string;
  customerEmail: string;
  movieTitle: string;
  showTime: string;
  location: string;
  experience: string;
  seats: string[];
  snacks: string[];
  totalPrice: number;
  paymentMethod: string;
  paymentStatus: "paid" | "refunded";
  status: "confirmed" | "cancelled";
  createdAt: string;
}

export interface TicketReceipt {
  bookingCode: string;
  seats: string[];
  movie: string;
  time: string;
  location: string;
  experience: string;
  snacks: string[];
  totalPrice: number;
  paymentMethod: string;
}

export interface AuthUser {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface AnalyticsPayload {
  kpis: {
    totalRevenueEgp: number;
    confirmedBookings: number;
    cancelledBookings: number;
    bookedSeats: number;
    occupancyRatePct: number;
  };
  revenueByBranch: { branch: string; revenue: number; count: number }[];
  revenueByMovie: { movie: string; revenue: number; count: number }[];
  recentAudits: {
    id: number;
    action: string;
    entityType: string;
    details: string;
    createdAt: string;
  }[];
}

export interface ReportJobItem {
  id: number;
  jobType: string;
  status: "queued" | "processing" | "completed" | "failed";
  resultSummaryJson: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AdminUserItem {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}
