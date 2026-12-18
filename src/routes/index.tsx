import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList, Utensils, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OceanAccent } from "@/components/OceanAccent";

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
    <main className="inicio-cozinha mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      <header className="flex shrink-0 items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 pt-3 text-center shadow-soft">
        <OceanAccent />
        <div>
          <h1 className="min-w-0 text-xl font-extrabold sm:text-3xl">COZINHA LEO CHOPP</h1>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Organização sob controle</p>
        </div>
      </header>
      <nav aria-label="Contagens" className="grid min-h-0 flex-1 grid-rows-2 gap-4">
        <Button asChild className="h-full min-h-0 justify-start whitespace-normal rounded-xl border border-primary px-6 text-xl font-extrabold shadow-soft sm:text-2xl">
          <Link to="/contagem"><ClipboardList className="mr-3" />CONTAGEM<ChevronRight className="ml-auto" /></Link>
        </Button>
        <Button asChild variant="secondary" className="h-full min-h-0 justify-start whitespace-normal rounded-xl border border-border bg-card px-6 text-xl font-extrabold text-secondary-foreground shadow-soft sm:text-2xl">
          <Link to="/utensilios"><Utensils className="mr-3" />UTENSÍLIOS<ChevronRight className="ml-auto" /></Link>
        </Button>
      </nav>
    </main>
  );
}
