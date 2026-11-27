import kitty from "@/assets/kitty-mascot.asset.json";

export function KittyAccent({ compact = false }: { compact?: boolean }) {
  return <img src={kitty.url} alt="Gatinha com laço rosa" width={compact ? 40 : 76} height={compact ? 40 : 76} className={compact ? "kitty-accent size-10" : "kitty-accent size-16 shrink-0 sm:size-19"} />;
}

export function KittyRibbon() {
  return (
    <div className="kitty-ribbon" aria-hidden="true">
      <span className="kitty-bow" />
      <span className="text-xs text-primary">♡</span>
      <KittyAccent compact />
      <span className="text-xs text-primary">♡</span>
      <span className="kitty-bow" />
    </div>
  );
}
