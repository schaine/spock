// PROTOTYPE switcher: flips between the variants of a throwaway design question.
// Never shown on Spock's real address. Arrow keys ← → also switch.
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export function PrototypeSwitcher({ variants, current }: { variants: { key: string; name: string }[]; current: string }) {
  const navigate = useNavigate();
  const index = Math.max(0, variants.findIndex((v) => v.key === current));
  const go = (step: number) => {
    const next = variants[(index + step + variants.length) % variants.length];
    navigate({ to: ".", search: { variant: next.key } as never, replace: true });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (typeof window !== "undefined" && window.location.hostname === "spock.aeroasset.workers.dev") return null;
  const variant = variants[index];
  return (
    <div className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#ff00aa] px-2 py-1.5 font-mono text-sm text-white shadow-lg">
      <button type="button" aria-label="Previous variant" className="rounded-full px-3 py-1 hover:bg-white/20" onClick={() => go(-1)}>
        ←
      </button>
      <span>
        Prototype {variant.key} ({variant.name})
      </span>
      <button type="button" aria-label="Next variant" className="rounded-full px-3 py-1 hover:bg-white/20" onClick={() => go(1)}>
        →
      </button>
    </div>
  );
}
