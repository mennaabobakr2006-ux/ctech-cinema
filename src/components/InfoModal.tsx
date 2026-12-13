import { useEffect } from "react";
import { X } from "lucide-react";

interface InfoModalProps {
  title: string | null;
  body: string | null;
  onClose: () => void;
}

export function InfoModal({ title, body, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!title) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [title, onClose]);

  if (!title || !body) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-zinc-800 bg-[#121216] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close information dialog"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 id="info-modal-title" className="font-display text-2xl font-bold text-white pr-8">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-300">{body}</p>
      </div>
    </div>
  );
}
