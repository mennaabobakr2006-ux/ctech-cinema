import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";
import { useCinemaSocket } from "../hooks/useCinemaSocket.ts";
import {
  AdminUserItem,
  AnalyticsPayload,
  BookingRecord,
  ReportJobItem,
  UserRole,
} from "../types.ts";

interface DashboardPageProps {
  onToast: (msg: string) => void;
}

export function DashboardPage({ onToast }: DashboardPageProps) {
  const { user, authFetch } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";

  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingTotalPages, setBookingTotalPages] = useState(1);
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingBranch, setBookingBranch] = useState("All");
  const [bookingStatus, setBookingStatus] = useState("All");

  const [jobs, setJobs] = useState<ReportJobItem[]>([]);
  const [creatingJob, setCreatingJob] = useState(false);

  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
  const [userPage, setUserPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);

  const [newTitle, setNewTitle] = useState("");
  const [newDuration, setNewDuration] = useState("2h 10m");
  const [newGenres, setNewGenres] = useState("Action,Drama");
  const [newLang, setNewLang] = useState("English");
  const [newSynopsis, setNewSynopsis] = useState("");
  const [addingMovie, setAddingMovie] = useState(false);
  const [posterUrl, setPosterUrl] = useState("");
  const [uploadingPoster, setUploadingPoster] = useState(false);

  const loadAnalyticsAndJobs = useCallback(async () => {
    try {
      const [analyticsRes, reportsRes] = await Promise.all([
        authFetch("/api/v1/admin/analytics"),
        authFetch("/api/v1/admin/reports"),
      ]);
      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
      if (reportsRes.ok) {
        const data = await reportsRes.json();
        setJobs(data.jobs || []);
      }
    } catch {
      // Ignore transient network errors during background refresh
    }
  }, [authFetch]);

  const loadBookings = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(bookingPage),
      limit: "6",
      scope: "all",
    });
    if (bookingSearch.trim()) params.set("search", bookingSearch.trim());
    if (bookingBranch !== "All") params.set("branch", bookingBranch);
    if (bookingStatus !== "All") params.set("status", bookingStatus);

    const res = await authFetch(`/api/v1/bookings?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setBookings(data.items || []);
      setBookingTotalPages(data.pagination?.totalPages || 1);
    }
  }, [authFetch, bookingPage, bookingSearch, bookingBranch, bookingStatus]);

  const loadUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    const res = await authFetch(`/api/v1/admin/users?page=${userPage}&limit=6`);
    if (res.ok) {
      const data = await res.json();
      setUsersList(data.users || []);
      setUserTotalPages(data.pagination?.totalPages || 1);
    }
  }, [authFetch, isSuperAdmin, userPage]);

  useEffect(() => {
    loadAnalyticsAndJobs();
  }, [loadAnalyticsAndJobs]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Keep metrics and report jobs in sync in real time
  useCinemaSocket((msg) => {
    if (msg.event === "dashboard:updated" || msg.event === "catalog:updated") {
      loadAnalyticsAndJobs();
      loadBookings();
    } else if (msg.event === "job:completed") {
      loadAnalyticsAndJobs();
      onToast("Your CSV report is ready to download.");
    }
  });

  const handleEnqueueReport = async (jobType: "revenue_summary" | "hall_occupancy") => {
    setCreatingJob(true);
    try {
      const res = await authFetch("/api/v1/admin/reports", {
        method: "POST",
        body: JSON.stringify({ jobType }),
      });
      if (res.ok) {
        onToast("Report job queued in background worker.");
        await loadAnalyticsAndJobs();
      }
    } catch {
      onToast("Could not queue report job.");
    } finally {
      setCreatingJob(false);
    }
  };

  const handleDownloadCsv = async (jobId: number) => {
    try {
      const res = await authFetch(`/api/v1/admin/reports/${jobId}/download`);
      if (!res.ok) {
        onToast("Report not ready yet.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ctech-report-${jobId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onToast("Failed to download CSV.");
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    const res = await authFetch(`/api/v1/bookings/${bookingId}/cancel`, {
      method: "PATCH",
    });
    if (res.ok) {
      onToast("Reservation cancelled by staff.");
      await Promise.all([loadBookings(), loadAnalyticsAndJobs()]);
    } else {
      onToast("Could not cancel reservation.");
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    const res = await authFetch(`/api/v1/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data?.error?.message || "Could not update user role.");
      return;
    }
    onToast(`Updated ${data.user.email} to ${role}`);
    await Promise.all([loadUsers(), loadAnalyticsAndJobs()]);
  };

  const handlePosterFile = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) {
      onToast("Poster must be a JPEG, PNG or WebP image up to 4MB.");
      return;
    }
    setUploadingPoster(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      const res = await authFetch("/api/v1/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data?.error?.message || "Poster upload failed.");
        return;
      }
      setPosterUrl(data.url);
      onToast("Poster uploaded to cloud storage.");
    } catch {
      onToast("Poster upload failed.");
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleAddMovie = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSynopsis.trim()) {
      onToast("Enter a movie title and synopsis.");
      return;
    }
    setAddingMovie(true);
    try {
      const res = await authFetch("/api/v1/admin/movies", {
        method: "POST",
        body: JSON.stringify({
          title: newTitle.trim(),
          duration: newDuration.trim(),
          genres: newGenres.trim(),
          language: newLang.trim(),
          synopsis: newSynopsis.trim(),
          imageUrl: posterUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data?.error?.message || "Could not add movie.");
        return;
      }
      setNewTitle("");
      setNewSynopsis("");
      setPosterUrl("");
      onToast(`Added "${data.movie.title}" to Now Showing across all branches.`);
      await loadAnalyticsAndJobs();
    } finally {
      setAddingMovie(false);
    }
  };

  const maxBranchRev = Math.max(
    1,
    ...(analytics?.revenueByBranch.map((b) => b.revenue) ?? [1])
  );
  const maxMovieRev = Math.max(
    1,
    ...(analytics?.revenueByMovie.map((m) => m.revenue) ?? [1])
  );

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider text-zinc-400">
            CINEMA MANAGEMENT · {user?.role === "super_admin" ? "SUPER ADMIN" : "STAFF"}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">
            Cinema Analytics &amp; Management
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={creatingJob}
            onClick={() => handleEnqueueReport("revenue_summary")}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-[#E50914] whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#E50914]" aria-hidden="true" />
            Export Revenue CSV
          </button>
          <button
            type="button"
            disabled={creatingJob}
            onClick={() => handleEnqueueReport("hall_occupancy")}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-[#E50914] whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#E50914]" aria-hidden="true" />
            Export Occupancy CSV
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-5">
          <div className="text-xs text-zinc-400">Confirmed Revenue</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {analytics ? `${analytics.kpis.totalRevenueEgp.toLocaleString()} EGP` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-5">
          <div className="text-xs text-zinc-400">Confirmed Bookings</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {analytics ? analytics.kpis.confirmedBookings : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-5">
          <div className="text-xs text-zinc-400">Hall Seat Occupancy</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {analytics ? `${analytics.kpis.occupancyRatePct}%` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-5">
          <div className="text-xs text-zinc-400">Cancelled / Refunded</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {analytics ? analytics.kpis.cancelledBookings : "—"}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">
            Revenue by Branch
          </h2>
          <p className="text-xs text-zinc-400">Confirmed ticket and concession sales (EGP)</p>

          <div className="mt-6">
            {analytics && analytics.revenueByBranch.length > 0 ? (
              <svg viewBox="0 0 420 180" className="w-full" role="img" aria-label="Revenue by Branch chart">
                {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                  const y = 140 - step * 110;
                  return (
                    <line
                      key={step}
                      x1="40"
                      x2="400"
                      y1={y}
                      y2={y}
                      stroke="#27272A"
                      strokeDasharray="3 3"
                    />
                  );
                })}
                {analytics.revenueByBranch.map((item, idx) => {
                  const barWidth = 64;
                  const gap = 46;
                  const x = 68 + idx * (barWidth + gap);
                  const height = Math.max(6, Math.round((item.revenue / maxBranchRev) * 110));
                  const y = 140 - height;
                  return (
                    <g key={item.branch}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={height}
                        rx="6"
                        fill="#E50914"
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fill="#F4F4F5"
                        fontSize="11"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {item.revenue}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y="162"
                        textAnchor="middle"
                        fill="#A1A1AA"
                        fontSize="12"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {item.branch}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <p className="py-12 text-center text-sm text-zinc-500">No branch revenue yet.</p>
            )}
          </div>
        </div>

        {/* Top Movies Revenue Chart */}
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">
            Box Office by Movie
          </h2>
          <p className="text-xs text-zinc-400">Confirmed ticket + concession sales</p>

          <div className="mt-5 space-y-3.5">
            {analytics && analytics.revenueByMovie.length > 0 ? (
              analytics.revenueByMovie.slice(0, 5).map((item) => {
                const pct = Math.max(4, Math.round((item.revenue / maxMovieRev) * 100));
                return (
                  <div key={item.movie} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">{item.movie}</span>
                      <span className="font-mono text-zinc-300 tabular-nums">
                        {item.revenue} EGP ({item.count})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#E50914]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="py-12 text-center text-sm text-zinc-500">No box office sales yet.</p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              All Hall Reservations
            </h2>
            <p className="text-xs text-zinc-400">
              Search, filter, or cancel guest bookings across all branches
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={bookingSearch}
                onChange={(e) => {
                  setBookingPage(1);
                  setBookingSearch(e.target.value);
                }}
                placeholder="Code, movie, email..."
                aria-label="Filter reservations"
                className="h-9 w-48 rounded-lg border border-zinc-700 bg-zinc-900 pl-8 pr-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter branch"
              value={bookingBranch}
              onChange={(e) => {
                setBookingPage(1);
                setBookingBranch(e.target.value);
              }}
              className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white focus:border-[#E50914] focus:outline-none"
            >
              <option value="All">All Branches</option>
              <option value="Cairo">Cairo</option>
              <option value="Alexandria">Alexandria</option>
              <option value="Giza">Giza</option>
            </select>

            <select
              aria-label="Filter status"
              value={bookingStatus}
              onChange={(e) => {
                setBookingPage(1);
                setBookingStatus(e.target.value);
              }}
              className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white focus:border-[#E50914] focus:outline-none"
            >
              <option value="All">All Status</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-2.5 pr-3 font-medium">Code</th>
                <th className="py-2.5 pr-3 font-medium">Guest</th>
                <th className="py-2.5 pr-3 font-medium">Movie</th>
                <th className="py-2.5 pr-3 font-medium">Branch / Time</th>
                <th className="py-2.5 pr-3 font-medium">Seats</th>
                <th className="py-2.5 pr-3 text-right font-medium">Total</th>
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500">
                    No reservations match your filter criteria.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b.bookingId} className="hover:bg-zinc-900/40">
                    <td className="py-3 pr-3 font-mono text-[#E50914] tabular-nums">
                      {b.bookingCode}
                    </td>
                    <td className="py-3 pr-3 text-zinc-200">{b.customerEmail}</td>
                    <td className="py-3 pr-3 font-medium text-white">{b.movieTitle}</td>
                    <td className="py-3 pr-3 text-zinc-400 tabular-nums">
                      {b.location} · {b.showTime}
                    </td>
                    <td className="py-3 pr-3 font-mono text-zinc-300 tabular-nums">
                      {b.seats.length > 0 ? b.seats.join(", ") : "—"}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-zinc-100 tabular-nums">
                      {b.totalPrice} EGP
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={
                          b.status === "confirmed" ? "text-emerald-400" : "text-zinc-500"
                        }
                      >
                        {b.status === "confirmed" ? "Confirmed" : "Cancelled"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      {b.status === "confirmed" ? (
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b.bookingId)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-red-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          Cancel
                        </button>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3 text-xs text-zinc-400">
          <span className="font-mono tabular-nums">
            Page {bookingPage} of {bookingTotalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={bookingPage <= 1}
              onClick={() => setBookingPage((p) => Math.max(1, p - 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-zinc-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={bookingPage >= bookingTotalPages}
              onClick={() => setBookingPage((p) => Math.min(bookingTotalPages, p + 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-zinc-200 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">
            Exported Reports
          </h2>
          <p className="text-xs text-zinc-400">
            Generate and download CSV summaries for revenue or hall occupancy
          </p>

          <div className="mt-4 space-y-2.5">
            {jobs.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                Use the Export buttons above to create a CSV report.
              </p>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-zinc-200">
                      #{job.id} · {job.jobType === "hall_occupancy" ? "Hall Occupancy" : "Revenue Summary"}
                    </div>
                    <div className="text-zinc-500">
                      Status:{" "}
                      <span
                        className={
                          job.status === "completed"
                            ? "text-emerald-400"
                            : job.status === "failed"
                            ? "text-red-400"
                            : "text-amber-400"
                        }
                      >
                        {job.status}
                      </span>
                    </div>
                  </div>
                  {job.status === "completed" && (
                    <button
                      type="button"
                      onClick={() => handleDownloadCsv(job.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-white hover:border-[#E50914]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download CSV
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Add New Movie */}
        <form onSubmit={handleAddMovie} className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">
            Schedule New Movie
          </h2>
          <p className="text-xs text-zinc-400">
            Publishes to Now Showing and provisions showtimes across all 6 halls
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Movie Title"
              required
              className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none sm:col-span-2"
            />
            <input
              type="text"
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
              placeholder="Duration (e.g. 2h 10m)"
              className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
            />
            <input
              type="text"
              value={newGenres}
              onChange={(e) => setNewGenres(e.target.value)}
              placeholder="Genres (Action,Drama)"
              className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
            />
            <input
              type="text"
              value={newLang}
              onChange={(e) => setNewLang(e.target.value)}
              placeholder="Language"
              className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none sm:col-span-2"
            />
            <textarea
              value={newSynopsis}
              onChange={(e) => setNewSynopsis(e.target.value)}
              placeholder="Brief synopsis..."
              rows={2}
              required
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <label htmlFor="poster-file" className="mb-1 block text-xs font-medium text-zinc-300">
                Poster image (optional, JPEG/PNG/WebP, max 4MB)
              </label>
              <input
                id="poster-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingPoster}
                onChange={(e) => void handlePosterFile(e.target.files?.[0])}
                className="block w-full text-xs text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-xs file:text-white"
              />
              {uploadingPoster && <p className="mt-1 text-xs text-zinc-400">Uploading...</p>}
              {posterUrl && (
                <img src={posterUrl} alt="Uploaded poster preview" className="mt-2 h-24 rounded-md border border-zinc-700" />
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={addingMovie || uploadingPoster}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c80711] disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {addingMovie ? "Publishing..." : "Publish Movie"}
          </button>
        </form>
      </section>

      {isSuperAdmin && (
        <section className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">
            Team &amp; Permissions
          </h2>
          <p className="text-xs text-zinc-400">
            Manage access roles across Standard User, Staff, and Super Admin accounts
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-400">
                  <th className="py-2.5 pr-4 font-medium">Name</th>
                  <th className="py-2.5 pr-4 font-medium">Email</th>
                  <th className="py-2.5 pr-4 font-medium">Current Role</th>
                  <th className="py-2.5 text-right font-medium">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium text-white">{u.fullName}</td>
                    <td className="py-3 pr-4 text-zinc-300">{u.email}</td>
                    <td className="py-3 pr-4 font-mono text-zinc-300">{u.role}</td>
                    <td className="py-3 text-right">
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="h-8 rounded border border-zinc-700 bg-zinc-900 px-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
                      >
                        <option value="user">user</option>
                        <option value="staff">staff</option>
                        <option value="super_admin">super_admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {userTotalPages > 1 && (
            <div className="mt-4 flex justify-end gap-2 text-xs">
              <button
                type="button"
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                className="cursor-pointer rounded border border-zinc-700 px-2.5 py-1 text-zinc-200 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={userPage >= userTotalPages}
                onClick={() => setUserPage((p) => Math.min(userTotalPages, p + 1))}
                className="cursor-pointer rounded border border-zinc-700 px-2.5 py-1 text-zinc-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}

      {/* Audit Trail */}
      {analytics && analytics.recentAudits.length > 0 && (
        <section className="rounded-xl border border-zinc-800 bg-[#121216] p-6">
          <h2 className="font-display text-lg font-semibold text-white">Recent Audit Trail</h2>
          <div className="mt-4 divide-y divide-zinc-800/70 text-xs">
            {analytics.recentAudits.map((log) => (
              <div key={log.id} className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row">
                <div>
                  <span className="font-mono font-semibold text-zinc-200">{log.action}</span>
                  <span className="mx-2 text-zinc-600">·</span>
                  <span className="text-zinc-400">{log.details}</span>
                </div>
                <span className="font-mono text-zinc-500 tabular-nums">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
