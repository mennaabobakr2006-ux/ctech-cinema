import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellRing, Check, Plus, Search, X } from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";
import { useCinemaSocket } from "../hooks/useCinemaSocket.ts";
import {
  BranchItem,
  ExperienceOption,
  HallItem,
  LocationOption,
  MovieItem,
  SnackCategory,
  SnackItem,
  TicketReceipt,
} from "../types.ts";
import { PosterVisual } from "../components/PosterVisual.tsx";
import { BookingModal } from "../components/BookingModal.tsx";
import { TicketModal } from "../components/TicketModal.tsx";
import { InfoModal } from "../components/InfoModal.tsx";

const HERO_IMAGE = "/assets/aistudio/home_b65be59b.jpg";
const GENRE_FILTERS = ["All", "Action", "Comedy", "Drama", "Romance", "Family", "Sci-Fi"] as const;
const SNACK_FILTERS: ("All" | SnackCategory)[] = [
  "All",
  "Popcorn & Snacks",
  "Beverages",
  "Hot Food",
];

interface StorefrontPageProps {
  onToast: (msg: string) => void;
}

export function StorefrontPage({ onToast }: StorefrontPageProps) {
  const { user, authFetch } = useAuth();
  const navigate = useNavigate();

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [halls, setHalls] = useState<HallItem[]>([]);
  const [snacks, setSnacks] = useState<SnackItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedLocation, setSelectedLocation] = useState<LocationOption>("Cairo");
  const [selectedExperience, setSelectedExperience] = useState<ExperienceOption>("Standard");
  const [selectedSnackIds, setSelectedSnackIds] = useState<Set<number>>(new Set());

  const [searchQuery, setSearchQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState<(typeof GENRE_FILTERS)[number]>("All");
  const [snackFilter, setSnackFilter] = useState<"All" | SnackCategory>("All");

  const [bookingMovie, setBookingMovie] = useState<MovieItem | null>(null);
  const [receipt, setReceipt] = useState<TicketReceipt | null>(null);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
  const [reminders, setReminders] = useState<string[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const res = await fetch("/api/v1/catalog");
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Failed to load catalog.");
      setMovies(data.movies || []);
      setBranches(data.branches || []);
      setHalls(data.halls || []);
      setSnacks(data.snacks || []);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Could not load cinema catalog.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!user) {
      setReminders([]);
      return;
    }
    authFetch("/api/v1/reminders")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.reminders)) setReminders(data.reminders);
      })
      .catch(() => undefined);
  }, [user, authFetch]);

  // Reload movies whenever staff publish a new title
  useCinemaSocket((msg) => {
    if (msg.event === "catalog:updated") {
      loadCatalog();
    }
  });

  const nowShowing = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movies
      .filter((m) => m.status === "now_showing")
      .filter((m) => {
        const genres = m.genres.split(",").map((g) => g.trim());
        const matchesQuery =
          !q ||
          m.title.toLowerCase().includes(q) ||
          genres.some((g) => g.toLowerCase().includes(q)) ||
          m.language.toLowerCase().includes(q);
        const matchesGenre = genreFilter === "All" || genres.includes(genreFilter);
        return matchesQuery && matchesGenre;
      });
  }, [movies, searchQuery, genreFilter]);

  const comingSoon = useMemo(
    () => movies.filter((m) => m.status === "coming_soon"),
    [movies]
  );

  const filteredSnacks = useMemo(() => {
    if (snackFilter === "All") return snacks;
    return snacks.filter((s) => s.category === snackFilter);
  }, [snacks, snackFilter]);

  const selectedSnacksTotal = useMemo(() => {
    let total = 0;
    selectedSnackIds.forEach((id) => {
      const item = snacks.find((s) => s.id === id);
      if (item) total += item.priceEgp;
    });
    return total;
  }, [snacks, selectedSnackIds]);

  const toggleSnack = (id: number) => {
    setSelectedSnackIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleNotify = async (title: string) => {
    if (!user) {
      onToast("Sign in to save release reminders.");
      navigate("/login");
      return;
    }
    try {
      const res = await authFetch("/api/v1/reminders", {
        method: "POST",
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.reminders)) {
        setReminders(data.reminders);
        onToast(
          data.subscribed
            ? `Reminder saved for ${title}.`
            : `Reminder removed for ${title}.`
        );
      }
    } catch {
      onToast("Could not update reminder.");
    }
  };

  return (
    <>
      <section className="relative overflow-hidden border-b border-zinc-800/80">
        {!heroImgFailed && (
          <img
            src={HERO_IMAGE}
            alt="Ctech Cinema marquee entrance at night"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-70"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/60 to-black/35" />

        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-widest text-zinc-400">
              CAIRO · ALEXANDRIA · GIZA
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-5xl lg:text-6xl">
              Reserve your cinema seat in seconds
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300">
              Pick your branch, hall format, showtime, and favorite seats, with snacks ready when you arrive.
            </p>
          </div>

          <div className="mt-8 space-y-4 rounded-xl border border-zinc-800 bg-[#121216]/90 p-4 backdrop-blur-md sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies, genres, or language..."
                  aria-label="Search movies"
                  className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900/90 pl-10 pr-10 text-sm text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-zinc-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
                  {(["Cairo", "Alexandria", "Giza"] as LocationOption[]).map((locName) => {
                    const active = selectedLocation === locName;
                    return (
                      <button
                        key={locName}
                        type="button"
                        onClick={() => {
                          setSelectedLocation(locName);
                          onToast(`Branch switched to ${locName}`);
                        }}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {locName}
                      </button>
                    );
                  })}
                </div>

                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
                  {(
                    [
                      { id: "Standard", label: "Standard", price: 120 },
                      { id: "Premiere", label: "Premiere VIP", price: 220 },
                    ] as const
                  ).map((exp) => {
                    const active = selectedExperience === exp.id;
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => {
                          setSelectedExperience(exp.id);
                          onToast(`Hall set to ${exp.label} (${exp.price} EGP/seat)`);
                        }}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                          active ? "bg-[#E50914] text-white" : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {exp.label} · {exp.price} EGP
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-20 px-4 py-14 sm:px-6">
        <section id="now-showing">
          <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Now Showing
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                {selectedLocation} · {selectedExperience === "Premiere" ? "Premiere VIP" : "Standard"} hall availability
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-lg border border-zinc-800 bg-[#121216] p-1">
              {GENRE_FILTERS.map((genre) => {
                const active = genreFilter === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setGenreFilter(genre)}
                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active ? "bg-[#E50914] text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>

          {loadingCatalog ? (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-96 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
                />
              ))}
            </div>
          ) : catalogError ? (
            <div className="mt-8 rounded-xl border border-red-900/60 bg-red-950/30 p-8 text-center">
              <p className="text-sm text-red-300">{catalogError}</p>
              <button
                type="button"
                onClick={loadCatalog}
                className="mt-4 cursor-pointer rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-white hover:border-[#E50914]"
              >
                Retry
              </button>
            </div>
          ) : nowShowing.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-zinc-800 bg-[#121216] py-14 text-center">
              <p className="text-sm text-zinc-400">
                No movies match your current search or genre filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setGenreFilter("All");
                }}
                className="mt-4 cursor-pointer rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-white hover:border-[#E50914]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {nowShowing.map((movie) => (
                <article
                  key={movie.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#121216] transition-transform duration-200 hover:-translate-y-0.5 hover:border-zinc-700"
                >
                  <PosterVisual
                    title={movie.title}
                    image={movie.imageUrl ?? undefined}
                    theme={movie.artworkTheme}
                    subtitle={movie.year}
                    className="aspect-[3/4] w-full"
                  />

                  <div className="flex flex-1 flex-col p-5">
                    <div className="text-xs text-zinc-400">
                      <span>{movie.duration}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{movie.genres.split(",").join(" / ")}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{movie.language}</span>
                    </div>

                    <h3 className="mt-1.5 font-display text-lg font-semibold text-white">
                      {movie.title}
                    </h3>

                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                      {movie.synopsis}
                    </p>

                    <button
                      type="button"
                      onClick={() => setBookingMovie(movie)}
                      className="mt-auto cursor-pointer rounded-lg bg-[#E50914] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] whitespace-nowrap"
                    >
                      Book Tickets
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="coming-soon">
          <div className="border-b border-zinc-800 pb-4">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Coming Soon
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Save a release reminder to be notified when seat booking opens
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {comingSoon.map((item) => {
              const isSubscribed = reminders.includes(item.title);
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#121216] sm:flex-row"
                >
                  <PosterVisual
                    title={item.title}
                    image={item.imageUrl ?? undefined}
                    theme={item.artworkTheme}
                    subtitle={item.releaseWindow ?? "Soon"}
                    className="h-72 w-full shrink-0 sm:h-auto sm:w-44"
                  />

                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <div className="text-xs text-zinc-400">
                        <span>{item.releaseWindow}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.genres.split(",").join(" / ")}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.language}</span>
                      </div>
                      <h3 className="mt-1.5 font-display text-xl font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                        {item.synopsis}
                      </p>
                    </div>

                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => handleToggleNotify(item.title)}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isSubscribed
                            ? "border-[#E50914] bg-[#E50914]/15 text-white"
                            : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500"
                        }`}
                      >
                        {isSubscribed ? (
                          <>
                            <BellRing className="h-3.5 w-3.5 text-[#E50914]" aria-hidden="true" />
                            Reminder Set
                          </>
                        ) : (
                          <>
                            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                            Notify Me
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section id="food-drinks">
          <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Food &amp; Drinks
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Pre-order concessions to bundle directly with your movie seats
                {selectedSnackIds.size > 0 && (
                  <span className="ml-2 font-mono text-zinc-200 tabular-nums">
                    ({selectedSnackIds.size} selected · {selectedSnacksTotal} EGP)
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-lg border border-zinc-800 bg-[#121216] p-1">
              {SNACK_FILTERS.map((cat) => {
                const active = snackFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSnackFilter(cat)}
                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active ? "bg-[#E50914] text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSnacks.map((snack) => {
              const added = selectedSnackIds.has(snack.id);
              return (
                <div
                  key={snack.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#121216] p-5"
                >
                  <div>
                    <div className="text-xs text-zinc-400">{snack.category}</div>
                    <h3 className="mt-1 font-display text-base font-semibold text-white">
                      {snack.name}
                    </h3>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-200 tabular-nums">
                      {snack.priceEgp} EGP
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSnack(snack.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      added
                        ? "border-[#E50914] bg-[#E50914] text-white"
                        : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {added ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Added
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 bg-[#070709]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="font-display text-lg font-bold text-white">Ctech</div>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Modern cinema halls across Cairo, Alexandria, and Giza with live seat selection and instant digital tickets.
            </p>
          </div>

          <div>
            <div className="text-sm font-semibold text-white">Contact</div>
            <p className="mt-2 font-mono text-sm text-zinc-400 tabular-nums">+20 1122334455</p>
            <p className="mt-1 text-sm text-zinc-400">support@ctech.com</p>
          </div>

          <div>
            <div className="text-sm font-semibold text-white">Information</div>
            <div className="mt-2 flex flex-col items-start gap-1.5 text-sm text-zinc-400">
              <button
                type="button"
                onClick={() =>
                  setInfoModal({
                    title: "About Ctech Cinema",
                    body: "Ctech Cinema operates Standard 4K Laser and Premiere VIP Dolby Atmos auditoriums in Cairo (City Stars), Alexandria (San Stefano), and Giza (Mall of Egypt) with real-time seat booking and express snack pickup.",
                  })
                }
                className="cursor-pointer hover:text-white"
              >
                About Us
              </button>
              <button
                type="button"
                onClick={() =>
                  setInfoModal({
                    title: "Privacy Policy",
                    body: "Your account and booking details are encrypted and stored securely. We never share or sell personal information to third parties.",
                  })
                }
                className="cursor-pointer hover:text-white"
              >
                Privacy Policy
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-zinc-900 px-4 py-5 text-center text-xs text-zinc-500">
          © 2026 Ctech Cinema Booking. All rights reserved.
        </div>
      </footer>

      <BookingModal
        movie={bookingMovie}
        branches={branches}
        halls={halls}
        snacks={snacks}
        selectedLocation={selectedLocation}
        selectedExperience={selectedExperience}
        selectedSnackIds={selectedSnackIds}
        onChangeLocation={setSelectedLocation}
        onChangeExperience={setSelectedExperience}
        onToggleSnack={toggleSnack}
        onClose={() => setBookingMovie(null)}
        onBookingConfirmed={(confirmedReceipt) => {
          setBookingMovie(null);
          setReceipt(confirmedReceipt);
        }}
        onToast={onToast}
      />

      <TicketModal
        receipt={receipt}
        onClose={() => setReceipt(null)}
        onViewBookings={() => {
          setReceipt(null);
          navigate("/bookings");
        }}
      />

      <InfoModal
        title={infoModal?.title ?? null}
        body={infoModal?.body ?? null}
        onClose={() => setInfoModal(null)}
      />
    </>
  );
}
