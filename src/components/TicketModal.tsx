import { useEffect } from "react";
import { CheckCircle2, Printer, Ticket, X } from "lucide-react";
import { TicketReceipt } from "../types.ts";

interface TicketModalProps {
  receipt: TicketReceipt | null;
  onClose: () => void;
  onViewBookings: () => void;
}

export function TicketModal({ receipt, onClose, onViewBookings }: TicketModalProps) {
  useEffect(() => {
    if (!receipt) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [receipt, onClose]);

  if (!receipt) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-xl border border-zinc-800 bg-[#121216] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close ticket confirmation"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 id="ticket-modal-title" className="mt-3 font-display text-2xl font-bold text-white">
            Booking Confirmed
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Present this booking code at the Ctech cinema gate
          </p>
        </div>

        <div className="mt-6 divide-y divide-dashed divide-zinc-700 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex items-center justify-between pb-4">
            <span className="flex items-center gap-2 text-xs font-medium text-zinc-400">
              <Ticket className="h-4 w-4 text-[#E50914]" aria-hidden="true" />
              TICKET CODE
            </span>
            <span className="font-mono text-lg font-bold tracking-wider text-[#E50914] tabular-nums">
              {receipt.bookingCode}
            </span>
          </div>

          <div className="space-y-2.5 py-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Movie</span>
              <span className="text-right font-semibold text-white">{receipt.movie}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Showtime</span>
              <span className="font-mono text-zinc-100 tabular-nums">{receipt.time}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Branch</span>
              <span className="text-zinc-100">{receipt.location}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Hall</span>
              <span className="text-zinc-100">{receipt.experience}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Seat(s)</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {receipt.seats.join(", ")}
              </span>
            </div>
            {receipt.snacks.length > 0 && (
              <div className="flex justify-between gap-4">
                <span className="text-zinc-400">Snacks</span>
                <span className="text-right text-zinc-200">{receipt.snacks.join(", ")}</span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Paid via</span>
              <span className="text-zinc-200">{receipt.paymentMethod}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4">
            <span className="text-sm text-zinc-400">Total Paid</span>
            <span className="font-mono text-xl font-bold text-white tabular-nums">
              {receipt.totalPrice} EGP
            </span>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </button>
          <button
            type="button"
            onClick={onViewBookings}
            className="flex-1 cursor-pointer rounded-lg bg-[#E50914] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] whitespace-nowrap"
          >
            My Bookings
          </button>
        </div>
      </div>
    </div>
  );
}
