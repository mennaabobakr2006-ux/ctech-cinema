import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CreditCard, MapPin, Sparkles, X } from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";
import { useCinemaSocket } from "../hooks/useCinemaSocket.ts";
import {
  BranchItem,
  ExperienceOption,
  HallItem,
  LocationOption,
  MovieItem,
  SeatItem,
  SnackItem,
  TicketReceipt,
} from "../types.ts";
import { PosterVisual } from "./PosterVisual.tsx";

const SHOWTIMES = ["10:00 AM", "01:30 PM", "04:45 PM", "08:00 PM"];
const PAYMENT_METHODS = ["Visa •••• 4242", "Meeza Card", "Apple Pay"];

interface BookingModalProps {
  movie: MovieItem | null;
  branches: BranchItem[];
  halls: HallItem[];
  snacks: SnackItem[];
  selectedLocation: LocationOption;
  selectedExperience: ExperienceOption;
  selectedSnackIds: Set<number>;
  onChangeLocation: (loc: LocationOption) => void;
  onChangeExperience: (exp: ExperienceOption) => void;
  onToggleSnack: (snackId: number) => void;
  onClose: () => void;
  onBookingConfirmed: (receipt: TicketReceipt) => void;
  onToast: (message: string) => void;
}

export function BookingModal({
  movie,
  branches,
  halls,
  snacks,
  selectedLocation,
  selectedExperience,
  selectedSnackIds,
  onChangeLocation,
  onChangeExperience,
  onToggleSnack,
  onClose,
  onBookingConfirmed,
  onToast,
}: BookingModalProps) {
  const { user, authFetch } = useAuth();
  const navigate = useNavigate();

  const [selectedTime, setSelectedTime] = useState<string>(SHOWTIMES[2]);
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [seats, setSeats] = useState<SeatItem[]>([]);
  const [seatRate, setSeatRate] = useState<number>(
    selectedExperience === "Premiere" ? 220 : 120
  );
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [seatsError, setSeatsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSeats = useCallback(async () => {
    if (!movie) return;
    setLoadingSeats(true);
    setSeatsError(null);
    try {
      const params = new URLSearchParams({
        movie: movie.title,
        time: selectedTime,
        location: selectedLocation,
        experience: selectedExperience,
      });
      const res = await fetch(`/api/v1/seats?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Unable to load seats.");
      }
      setSeats(data.seats || []);
      if (typeof data.priceEgp === "number") setSeatRate(data.priceEgp);
    } catch (err) {
      setSeatsError(err instanceof Error ? err.message : "Could not load seats.");
    } finally {
      setLoadingSeats(false);
    }
  }, [movie, selectedTime, selectedLocation, selectedExperience]);

  useEffect(() => {
    if (!movie) return;
    setSelectedSeatIds([]);
    loadSeats();
  }, [movie, loadSeats]);

  // Sync seat holds and bookings in real time while the modal is open
  useCinemaSocket((msg) => {
    if (!movie) return;
    const p = msg.payload;
    const sameShowtime =
      p.movie === movie.title &&
      p.time === selectedTime &&
      p.location === selectedLocation &&
      p.experience === selectedExperience;

    if (!sameShowtime) return;

    if (msg.event === "seat:booked" || msg.event === "seat:released") {
      loadSeats();
      if (msg.event === "seat:booked" && Array.isArray(p.seatIds)) {
        setSelectedSeatIds((prev) =>
          prev.filter((id) => !(p.seatIds as number[]).includes(id))
        );
      }
    } else if (msg.event === "seat:hold_changed" && p.userId !== user?.id) {
      const targetSeatId = Number(p.seatId);
      setSeats((prev) =>
        prev.map((s) =>
          s.seatId === targetSeatId && s.status !== "booked"
            ? { ...s, status: p.action === "release" ? "available" : "held" }
            : s
        )
      );
    }
  });

  useEffect(() => {
    if (!movie) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [movie, onClose]);

  if (!movie) return null;

  const selectedSeatsList = seats.filter((s) => selectedSeatIds.includes(s.seatId));
  const selectedSnackItems = snacks.filter((s) => selectedSnackIds.has(s.id));
  const snacksTotal = selectedSnackItems.reduce((sum, s) => sum + s.priceEgp, 0);
  const grandTotal = selectedSeatsList.length * seatRate + snacksTotal;

  const toggleSeat = (seat: SeatItem) => {
    if (seat.status === "booked") return;
    if (seat.status === "held" && !selectedSeatIds.includes(seat.seatId)) {
      onToast(`Seat ${seat.seatNumber} is currently held by another guest.`);
      return;
    }

    const willSelect = !selectedSeatIds.includes(seat.seatId);
    setSelectedSeatIds((prev) =>
      willSelect ? [...prev, seat.seatId] : prev.filter((id) => id !== seat.seatId)
    );

    if (user) {
      void authFetch("/api/v1/seats/hold", {
        method: "POST",
        body: JSON.stringify({
          movie: movie.title,
          time: selectedTime,
          location: selectedLocation,
          experience: selectedExperience,
          seatId: seat.seatId,
          action: willSelect ? "hold" : "release",
        }),
      }).catch(() => undefined);
    }
  };

  const handleConfirm = async () => {
    if (!user) {
      onToast("Please sign in first to confirm your reservation.");
      onClose();
      navigate("/login");
      return;
    }

    if (selectedSeatIds.length === 0) {
      onToast("Select at least one available seat to continue.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch("/api/v1/bookings", {
        method: "POST",
        body: JSON.stringify({
          seatIds: selectedSeatIds,
          movie: movie.title,
          time: selectedTime,
          location: selectedLocation,
          experience: selectedExperience,
          paymentMethod,
          snacks: selectedSnackItems.map((s) => s.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data?.error?.message || "Booking failed. Please try again.");
        await loadSeats();
        setSelectedSeatIds([]);
        return;
      }

      onBookingConfirmed({
        bookingCode: data.bookingCode,
        seats: data.seats,
        movie: data.movie,
        time: data.time,
        location: data.location,
        experience: data.experience,
        snacks: data.snacks || [],
        totalPrice: data.totalPrice,
        paymentMethod: data.paymentMethod || paymentMethod,
      });
    } catch {
      onToast("Network error while confirming booking.");
    } finally {
      setSubmitting(false);
    }
  };

  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const activeBranch = branches.find((b) => b.name === selectedLocation);
  const hallOptions = halls.filter((h) => h.branchId === activeBranch?.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-zinc-800 bg-[#121216] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close booking dialog"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900/90 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col gap-5 border-b border-zinc-800 p-6 sm:flex-row sm:items-start">
          <div className="h-44 w-32 shrink-0 overflow-hidden rounded-lg border border-zinc-800">
            <PosterVisual
              title={movie.title}
              image={movie.imageUrl ?? undefined}
              theme={movie.artworkTheme}
              className="h-full w-full"
            />
          </div>
          <div className="min-w-0 flex-1 pr-10">
            <div className="text-xs font-medium text-zinc-400">
              <span>{movie.rating}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{movie.duration}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{movie.genres.split(",").join(" / ")}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{movie.language}</span>
            </div>
            <h2
              id="booking-modal-title"
              className="mt-1.5 font-display text-2xl font-bold text-white sm:text-3xl"
            >
              {movie.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">{movie.synopsis}</p>
          </div>
        </div>

        <div className="space-y-6 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-location"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
              >
                <MapPin className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                Cinema Branch
              </label>
              <select
                id="modal-location"
                value={selectedLocation}
                onChange={(e) => onChangeLocation(e.target.value as LocationOption)}
                className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
              >
                {branches.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name} — {loc.address.split(",")[0]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-experience"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
              >
                <Sparkles className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                Hall Experience
              </label>
              <select
                id="modal-experience"
                value={selectedExperience}
                onChange={(e) => onChangeExperience(e.target.value as ExperienceOption)}
                className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
              >
                {(hallOptions.length > 0
                  ? hallOptions
                  : [
                      { experienceType: "Standard", priceEgp: 120 },
                      { experienceType: "Premiere", priceEgp: 220 },
                    ]
                ).map((h) => (
                  <option key={h.experienceType} value={h.experienceType}>
                    {h.experienceType === "Premiere" ? "Premiere VIP" : "Standard"} ({h.priceEgp} EGP / seat)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Showtimes */}
          <div>
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-white">Showtime</h3>
              <span className="text-xs text-zinc-400">{todayLabel}</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {SHOWTIMES.map((time) => {
                const active = selectedTime === time;
                return (
                  <button
                    key={time}
                    type="button"
                    onClick={() => setSelectedTime(time)}
                    className={`cursor-pointer rounded-lg border px-4 py-2.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? "border-[#E50914] bg-[#E50914] text-white"
                        : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {time}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-zinc-800 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">Select Seats</h3>
              <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded border border-zinc-600 bg-zinc-800" />
                  Available
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#E50914] text-[9px] text-white">
                    ✓
                  </span>
                  Selected
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded border border-amber-600 bg-amber-950/60 text-[9px] text-amber-300">
                    •
                  </span>
                  Held
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded border border-zinc-800 bg-zinc-950 text-[9px] text-zinc-600">
                    ×
                  </span>
                  Booked
                </span>
              </div>
            </div>

            <div className="mx-auto mt-5 max-w-xs">
              <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-transparent via-[#E50914] to-transparent opacity-80" />
              <div className="mt-1.5 text-center font-mono text-[11px] tracking-[0.25em] text-zinc-500">
                SCREEN
              </div>
            </div>

            {loadingSeats ? (
              <div className="py-10 text-center text-sm text-zinc-400">
                Loading hall availability...
              </div>
            ) : seatsError ? (
              <div className="py-8 text-center text-sm text-red-400">{seatsError}</div>
            ) : (
              <div className="mx-auto mt-5 grid max-w-xs grid-cols-4 gap-3">
                {seats.map((seat) => {
                  const isBooked = seat.status === "booked";
                  const isSelected = selectedSeatIds.includes(seat.seatId);
                  const isHeldByOther = seat.status === "held" && !isSelected;
                  return (
                    <button
                      key={seat.seatId}
                      type="button"
                      disabled={isBooked}
                      onClick={() => toggleSeat(seat)}
                      aria-label={`Seat ${seat.seatNumber} — ${
                        isBooked
                          ? "Booked"
                          : isSelected
                          ? "Selected"
                          : isHeldByOther
                          ? "Held by another guest"
                          : "Available"
                      }`}
                      className={`relative flex h-12 items-center justify-center rounded-lg border font-mono text-xs font-semibold transition-all tabular-nums ${
                        isBooked
                          ? "cursor-not-allowed border-zinc-800 bg-zinc-950 text-zinc-600 line-through"
                          : isSelected
                          ? "cursor-pointer border-[#E50914] bg-[#E50914] text-white shadow-sm"
                          : isHeldByOther
                          ? "cursor-not-allowed border-amber-700 bg-amber-950/40 text-amber-300"
                          : "cursor-pointer border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-zinc-400 hover:bg-zinc-800"
                      }`}
                    >
                      <span>{seat.seatNumber}</span>
                      {isSelected && <Check className="ml-1 h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Snacks & Payment */}
          <div className="grid grid-cols-1 gap-5 border-t border-zinc-800 pt-5 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Concessions (Optional)</h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {snacks.map((snack) => {
                  const active = selectedSnackIds.has(snack.id);
                  return (
                    <button
                      key={snack.id}
                      type="button"
                      onClick={() => onToggleSnack(snack.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        active
                          ? "border-[#E50914] bg-[#E50914]/15 text-white"
                          : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {snack.name} ({snack.priceEgp} EGP)
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-payment"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
              >
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                Payment Method
              </label>
              <select
                id="modal-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 border-t border-zinc-800 pt-5 sm:flex-row sm:items-center">
            <div>
              <div className="text-xs text-zinc-400">
                {selectedSeatsList.length > 0
                  ? `${selectedSeatsList.length} seat${
                      selectedSeatsList.length > 1 ? "s" : ""
                    } (${selectedSeatsList.map((s) => s.seatNumber).join(", ")}) · ${selectedExperience}${
                      selectedSnackItems.length > 0
                        ? ` · ${selectedSnackItems.length} snack${
                            selectedSnackItems.length > 1 ? "s" : ""
                          }`
                        : ""
                    }`
                  : "Pick one or more available seats"}
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold text-white tabular-nums">
                {grandTotal} EGP
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || (Boolean(user) && selectedSeatIds.length === 0)}
              onClick={handleConfirm}
              className="cursor-pointer rounded-lg bg-[#E50914] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 whitespace-nowrap shrink-0"
            >
              {!user
                ? "Sign In to Book"
                : submitting
                ? "Processing Payment..."
                : "Confirm & Pay"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
