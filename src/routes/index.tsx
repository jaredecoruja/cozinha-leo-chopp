import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList, Utensils, ChevronRight, Flame, ChefHat } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "COZINHA LEO CHOPP — Início" },
    { name: "description", content: "Contagem de insumos e utensílios da Cozinha Leo Chopp." },
    { property: "og:title", content: "COZINHA LEO CHOPP — Início" },
    { property: "og:description", content: "Acesse as contagens da cozinha e dos utensílios." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Inicio,
});

function Inicio() {
  return (
    <main className="inicio-cozinha mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="anim-entra flex shrink-0 flex-col items-center gap-1 pt-2 text-center">
        <div className="vapor relative mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 ring-1 ring-primary/40">
          <span /><span /><span />
          <ChefHat className="h-8 w-8 text-primary" />
          <Flame className="chama absolute -bottom-2 -right-2 h-6 w-6 text-primary" />
        </div>
        <h1 className="titulo-brasa text-3xl font-black tracking-tight sm:text-4xl">
          COZINHA LEO CHOPP
        </h1>
        <p className="text-sm font-semibold text-muted-foreground">
          Contagem da cozinha, direto do fogão para a planilha
        </p>
      </header>
      <nav aria-label="Contagens" className="grid min-h-0 flex-1 grid-rows-2 gap-4">
        <Link
          to="/contagem"
          className="cartao-cozinha anim-entra anim-entra-1 flex items-center gap-4 rounded-3xl bg-gradient-to-br from-primary to-[oklch(0.52_0.19_38)] px-6 text-primary-foreground shadow-[0_18px_40px_-12px_oklch(0.68_0.19_48/65%)]"
        >
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-black/20">
            <ClipboardList className="h-9 w-9" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-2xl font-black sm:text-3xl">CONTAGEM</span>
            <span className="block text-sm font-bold opacity-80">Insumos e estoque da cozinha</span>
          </span>
          <ChevronRight className="h-8 w-8 shrink-0" />
        </Link>
        <Link
          to="/utensilios"
          className="cartao-cozinha anim-entra anim-entra-2 flex items-center gap-4 rounded-3xl border border-border bg-card/90 px-6 text-card-foreground shadow-[0_18px_40px_-18px_oklch(0_0_0/80%)] backdrop-blur"
        >
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 ring-1 ring-primary/35">
            <Utensils className="h-9 w-9 text-primary" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-2xl font-black sm:text-3xl">UTENSÍLIOS</span>
            <span className="block text-sm font-bold text-muted-foreground">Copos, pratos, talheres e torres</span>
          </span>
          <ChevronRight className="h-8 w-8 shrink-0 text-primary" />
        </Link>
      </nav>
      <p className="anim-entra anim-entra-3 shrink-0 text-center text-xs font-semibold text-muted-foreground">
        Leo Chopp · Água Fria
      </p>
    </main>
  );
}
