import { Fish, Waves } from "lucide-react";

export function OceanAccent({ compact = false }: { compact?: boolean }) {
  const size = compact ? "size-5" : "size-8";
  return (
    <span className={`ocean-mark shrink-0 ${compact ? "size-9" : "size-14 sm:size-16"}`} aria-hidden="true">
      <Fish className={size} strokeWidth={2.4} />
    </span>
  );
}

export function OceanRibbon() {
  return (
    <div className="ocean-ribbon" aria-hidden="true">
      <Waves className="size-4" />
      <span>Fenda do Biquíni</span>
      <span className="text-base leading-none">✦</span>
      <span>Cozinha Leo Chopp</span>
      <Waves className="size-4" />
    </div>
  );
}
