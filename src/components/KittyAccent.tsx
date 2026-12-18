export function KittyAccent({ compact = false }: { compact?: boolean }) {
  return (
    <span
      role="img"
      aria-label="Esponja chef de cozinha"
      className={
        compact
          ? "bob-accent size-10 text-3xl"
          : "bob-accent size-16 shrink-0 text-6xl sm:size-19"
      }
    >
      🧽
    </span>
  );
}

export function KittyRibbon() {
  return (
    <div className="kitty-ribbon" aria-hidden="true">
      <span className="text-xl">🍍</span>
      <span className="text-xs text-primary">🫧</span>
      <KittyAccent compact />
      <span className="text-xs text-primary">🫧</span>
      <span className="text-xl">🍔</span>
    </div>
  );
}
