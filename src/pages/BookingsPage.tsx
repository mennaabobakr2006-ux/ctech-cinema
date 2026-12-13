import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search, Ticket, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";
import { useCinemaSocket } from "../hooks/useCinemaSocket.ts";
import { BookingRecord } from "../types.ts";

interface BookingsPageProps {
  onToast: (msg: string) => void;
}

export function BookingsPage({ onToast }: BookingsPageProps) {
  const { user, authFetch } = useAuth();
  const [items, setItems] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "6",
        scope: "mine",
      });
      if (search.trim()) params.set("search", search.trim());
      if (branchFilter !== "All") params.set("branch", branchFilter);
      if (statusFilter !== "All") params.set("status", statusFilter);

      const res = await authFetch(`/api/v1/bookings?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalCount(data.pagination?.total || 0);
      }
    } catch {
      onToast("Could not load bookings.");
    } finally {
      setLoading(false);
    }
  }, [authFetch, page, search, branchFilter, statusFilter, onToast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useCinemaSocket((msg) => {
    if (msg.event === "dashboard:updated") {
      loadBookings();
    }
  });

  const handleCancel = async (bookingId: number) => {
    setCancellingId(bookingId);
    try {
      const res = await authFetch(`/api/v1/bookings/${bookingId}/cancel`, {
        method: "PATCH",
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data?.error?.message || "Could not cancel booking.");
        return;
      }
      onToast("Booking cancelled, refunded, and seats released.");
      await loadBookings();
    } catch {
      onToast("Network error while cancelling booking.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Signed in as {user?.fullName} ({user?.email}) ·{" "}
            <span className="font-mono tabular-nums">{totalCount}</span> reservation(s)
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by booking code or movie..."
            aria-label="Search bookings"
            className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by branch"
          value={branchFilter}
          onChange={(e) => {
            setPage(1);
            setBranchFilter(e.target.value);
          }}
          className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
        >
          <option value="All">All Branches</option>
          <option value="Cairo">Cairo</option>
          <option value="Alexandria">Alexandria</option>
          <option value="Giza">Giza</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
        >
          <option value="All">All Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/40"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 py-14 text-center">
            <Ticket className="mx-auto h-8 w-8 text-zinc-600" aria-hidden="true" />
            <p className="mt-3 text-sm text-zinc-400">
              No matching bookings found. Reserve seats from the movie catalog.
            </p>
          </div>
        ) : (
          items.map((b) => (
            <div
              key={b.bookingId}
              className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-[#121216] p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-display text-lg font-semibold text-white">
                    {b.movieTitle}
                  </span>
                  <span className="font-mono text-xs text-[#E50914] tabular-nums">
                    {b.bookingCode}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      b.status === "confirmed" ? "text-emerald-400" : "text-zinc-500"
                    }`}
                  >
                    {b.status === "confirmed" ? "Confirmed" : "Cancelled · Refunded"}
                  </span>
                </div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  <span>{b.showTime}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{b.location}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{b.experience}</span>
                  {b.seats.length > 0 && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Seats {b.seats.join(", ")}</span>
                    </>
                  )}
                </div>
                {b.snacks.length > 0 && (
                  <div className="text-xs text-zinc-400">
                    Concessions: {b.snacks.join(", ")}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="text-right">
                  <div className="font-mono text-base font-semibold text-white tabular-nums">
                    {b.totalPrice} EGP
                  </div>
                  <div className="text-[11px] text-zinc-500">{b.paymentMethod}</div>
                </div>

                {b.status === "confirmed" && (
                  <button
                    type="button"
                    disabled={cancellingId === b.bookingId}
                    onClick={() => handleCancel(b.bookingId)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-red-500 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {cancellingId === b.bookingId ? "Cancelling..." : "Cancel"}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between border-t border-zinc-800 pt-4 text-xs text-zinc-400">
          <span className="font-mono tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
