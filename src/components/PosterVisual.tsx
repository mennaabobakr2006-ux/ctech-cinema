import { useState } from "react";
import { ArtworkTheme } from "../types";

interface PosterVisualProps {
  title: string;
  image?: string;
  theme: ArtworkTheme;
  subtitle?: string;
  className?: string;
}

const THEME_CONFIG: Record<
  ArtworkTheme,
  { bg: string; accent: string; caption: string }
> = {
  espionage: {
    bg: "from-zinc-900 via-red-950/70 to-black",
    accent: "#E50914",
    caption: "NOIR THRILLER",
  },
  jazz: {
    bg: "from-amber-950/60 via-zinc-900 to-black",
    accent: "#D97706",
    caption: "CONSERVATORY EDITION",
  },
  academy: {
    bg: "from-stone-900 via-amber-950/40 to-zinc-950",
    accent: "#B45309",
    caption: "AUTUMN ARCHIVE",
  },
  hunger: {
    bg: "from-zinc-950 via-orange-950/50 to-zinc-900",
    accent: "#EA580C",
    caption: "ARENA TRIBUTE",
  },
  goodwill: {
    bg: "from-slate-900 via-emerald-950/40 to-zinc-950",
    accent: "#10B981",
    caption: "BOSTON CLASSIC",
  },
  sevendogs: {
    bg: "from-zinc-950 via-red-950/60 to-stone-950",
    accent: "#E50914",
    caption: "CAIRO PREMIERE",
  },
  arcane: {
    bg: "from-indigo-950/50 via-zinc-900 to-black",
    accent: "#F59E0B",
    caption: "COLLECTOR SCREENING",
  },
  mummy: {
    bg: "from-amber-950/70 via-stone-900 to-black",
    accent: "#D97706",
    caption: "DESERT EXPEDITION",
  },
  interstellar: {
    bg: "from-slate-950 via-sky-950/50 to-black",
    accent: "#38BDF8",
    caption: "70MM IMAX REVIVAL",
  },
  dune: {
    bg: "from-amber-950/60 via-stone-950 to-black",
    accent: "#F97316",
    caption: "ARRAKIS CHRONICLE",
  },
};

function PosterVectorMotif({ theme, accent }: { theme: ArtworkTheme; accent: string }) {
  switch (theme) {
    case "hunger":
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="100" cy="115" r="62" fill="none" stroke={accent} strokeWidth="2.5" />
          <circle cx="100" cy="115" r="52" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <path d="M100 40 L100 190 M68 158 L100 65 L132 158" fill="none" stroke="#F4F4F5" strokeWidth="2" />
          <polygon points="100,32 94,48 106,48" fill={accent} />
        </svg>
      );
    case "goodwill":
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-90" aria-hidden="true">
          <rect x="24" y="42" width="152" height="106" rx="4" fill="rgba(24,24,27,0.7)" stroke="rgba(255,255,255,0.18)" />
          <path d="M40 78 Q70 60 95 82 T155 76" fill="none" stroke={accent} strokeWidth="2" />
          <path d="M45 108 L145 108 M75 94 L115 124" fill="none" stroke="rgba(244,244,245,0.55)" strokeWidth="1.5" />
          <circle cx="130" cy="76" r="10" fill="none" stroke="#F4F4F5" strokeWidth="1.5" />
        </svg>
      );
    case "sevendogs":
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-90" aria-hidden="true">
          <polygon points="100,45 162,150 38,150" fill="none" stroke={accent} strokeWidth="2.5" />
          <polygon points="100,72 138,138 62,138" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.2" />
          <text x="100" y="128" textAnchor="middle" fill="#F4F4F5" fontSize="34" fontWeight="700" fontFamily="Outfit, sans-serif">
            7
          </text>
        </svg>
      );
    case "interstellar":
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-90" aria-hidden="true">
          <ellipse cx="100" cy="112" rx="78" ry="18" fill="none" stroke={accent} strokeWidth="2" transform="rotate(-14 100 112)" />
          <circle cx="100" cy="112" r="26" fill="#09090B" stroke="#E0F2FE" strokeWidth="1.5" />
          <circle cx="48" cy="58" r="1.5" fill="#fff" />
          <circle cx="154" cy="72" r="1.5" fill="#fff" />
          <circle cx="142" cy="168" r="1.2" fill="#fff" />
        </svg>
      );
    case "dune":
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="100" cy="84" r="34" fill="none" stroke={accent} strokeWidth="2" />
          <path d="M18 158 Q70 118 118 148 T184 140 L184 180 L18 180 Z" fill="rgba(249,115,22,0.16)" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 200 240" className="h-full w-full opacity-80" aria-hidden="true">
          <rect x="35" y="45" width="130" height="150" fill="none" stroke={accent} strokeWidth="1.5" />
          <circle cx="100" cy="120" r="40" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
        </svg>
      );
  }
}

export function PosterVisual({ title, image, theme, subtitle, className = "" }: PosterVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const cfg = THEME_CONFIG[theme];

  if (image && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-zinc-900 ${className}`}>
        <img
          src={image}
          alt={`${title} cinema poster`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-b ${cfg.bg} p-5 ${className}`}
    >
      <div className="flex items-center justify-between text-[11px] font-medium tracking-widest text-zinc-400">
        <span>CTECH SCREENING</span>
        <span>{subtitle || cfg.caption}</span>
      </div>

      <div className="my-auto flex h-44 items-center justify-center">
        <PosterVectorMotif theme={theme} accent={cfg.accent} />
      </div>

      <div className="border-t border-white/10 pt-3">
        <div className="font-display text-xl font-semibold tracking-tight text-white">
          {title}
        </div>
        <div className="mt-1 text-xs text-zinc-400">{cfg.caption}</div>
      </div>
    </div>
  );
}
