import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, Save, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OceanAccent } from "@/components/OceanAccent";
import { useUtensilios } from "@/hooks/use-utensilios";
import { valorCampo, textoWhatsApp, textoWhatsAppPerdas, mesAtualSP, mesValido, type ItemRelatorioPerdas } from "@/lib/utensilios-model";
import { getRelatorioPerdas } from "@/lib/utensilios.functions";
import { formatarDataHora } from "@/lib/contagem-model";

export const Route = createFileRoute("/utensilios")({
  head: () => ({ meta: [
    { title: "Utensílios — Cozinha Leo Chopp" },
    { name: "description", content: "Contagem compartilhada de utensílios com salvamento automático na planilha." },
    { property: "og:title", content: "Utensílios — Cozinha Leo Chopp" },
    { property: "og:description", content: "Confira e atualize as quantidades de utensílios da cozinha." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Utensilios,
});

function Utensilios() {
  const app = useUtensilios();
  const pendentes = Object.keys(app.edicoes).length;
  const lerRelatorioPerdas = useServerFn(getRelatorioPerdas);
  const [mostrarPerdas, setMostrarPerdas] = useState(false);
  const [mesInicial, setMesInicial] = useState(() => mesAtualSP());
  const [mesFinal, setMesFinal] = useState(() => mesAtualSP());
  const [relatorio, setRelatorio] = useState<{ itens: ItemRelatorioPerdas[]; total: number } | null>(null);
  const [periodoRelatorio, setPeriodoRelatorio] = useState<{ inicial: string; final: string } | null>(null);
  const [carregandoPerdas, setCarregandoPerdas] = useState(false);
  const [erroPerdas, setErroPerdas] = useState("");

  const consultarPerdas = async (inicial: string, final: string) => {
    if (!mesValido(inicial) || !mesValido(final)) {
      setErroPerdas("INFORME OS MESES INICIAL E FINAL.");
      return;
    }
    if (inicial > final) {
      setErroPerdas("O MÊS INICIAL NÃO PODE SER DEPOIS DO MÊS FINAL.");
      return;
    }
    setCarregandoPerdas(true);
    setErroPerdas("");
    try {
      setRelatorio(await lerRelatorioPerdas({ data: { mesInicial: inicial, mesFinal: final } }));
      setPeriodoRelatorio({ inicial, final });
    } catch (erro) {
      setRelatorio(null);
      setErroPerdas(erro instanceof Error ? erro.message : "NÃO FOI POSSÍVEL LER O HISTÓRICO DE PERDAS.");
    } finally {
      setCarregandoPerdas(false);
    }
  };

  const abrirPerdas = () => {
    setMostrarPerdas(true);
    void consultarPerdas(mesInicial, mesFinal);
  };
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-44 pt-5">
      <Link to="/" className="link-voltar mb-4">← Início</Link>
      <header className="flex items-center gap-3 rounded-lg bg-card px-4 pt-3">
        <OceanAccent />
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">UTENSÍLIOS</h1>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            Última modificação: {app.dados.ultimaModificacao ? formatarDataHora(app.dados.ultimaModificacao) : "ainda não registrada"}
          </p>
        </div>
      </header>
      <div className="my-4 rounded-lg border border-border bg-card p-3 text-sm" role="status" aria-live="polite">
        {app.status}
        {pendentes > 0 && <span className="block mt-1 font-semibold">{pendentes} alteração(ões) pendente(s)</span>}
      </div>
      {mostrarPerdas && <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/50 px-4 py-6" role="dialog" aria-modal="true" aria-label="Relatório de perdas">
        <div className="w-full max-w-2xl rounded-lg border border-border bg-card p-4 shadow-soft">
          <h2 className="text-xl font-extrabold tracking-tight text-foreground">RELATÓRIO DE PERDAS</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold uppercase text-foreground">
              MÊS INICIAL
              <input type="month" value={mesInicial} onChange={(e) => setMesInicial(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-input bg-secondary px-2 text-base font-bold text-foreground outline-none focus:ring-2 focus:ring-ring" />
            </label>
            <label className="text-sm font-semibold uppercase text-foreground">
              MÊS FINAL
              <input type="month" value={mesFinal} onChange={(e) => setMesFinal(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-input bg-secondary px-2 text-base font-bold text-foreground outline-none focus:ring-2 focus:ring-ring" />
            </label>
          </div>
          <Button className="mt-3 h-11 w-full" disabled={carregandoPerdas} onClick={() => void consultarPerdas(mesInicial, mesFinal)}>
            {carregandoPerdas ? "CONSULTANDO…" : "CONSULTAR"}
          </Button>
          {erroPerdas && <p role="alert" className="mt-3 rounded-lg bg-secondary p-3 text-sm font-semibold text-destructive">{erroPerdas}</p>}
          {relatorio && <ul className="mt-4 space-y-2">
            {relatorio.itens.map((item) => <li key={item.linha} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <span className="min-w-0 break-words text-sm font-semibold uppercase text-foreground">{item.produto.toLocaleUpperCase("pt-BR")}</span>
              <span className="shrink-0 text-lg font-extrabold text-foreground">{item.perda}</span>
            </li>)}
            <li className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary p-3">
              <span className="text-sm font-extrabold uppercase text-foreground">TOTAL</span>
              <span className="text-lg font-extrabold text-foreground">{relatorio.total}</span>
            </li>
          </ul>}
          {relatorio && periodoRelatorio && !carregandoPerdas ? <Button asChild className="mt-4 h-11 w-full bg-green-600 font-extrabold text-white hover:bg-green-700">
            <a href={`https://wa.me/?text=${encodeURIComponent(textoWhatsAppPerdas(relatorio, periodoRelatorio.inicial, periodoRelatorio.final))}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar relatório de perdas no WhatsApp"><Share2 />WHATSAPP</a>
          </Button> : <Button className="mt-4 h-11 w-full bg-green-600 font-extrabold text-white hover:bg-green-700" disabled><Share2 />WHATSAPP</Button>}
          <Button variant="secondary" className="mt-3 h-11 w-full" onClick={() => setMostrarPerdas(false)}>FECHAR</Button>
        </div>
      </div>}
      {app.erro && <div role="alert" className="mb-4 rounded-lg border border-destructive bg-card p-3 text-sm text-destructive">
        <p>{app.erro}</p>
        <Button variant="outline" className="mt-2" onClick={() => void app.atualizar(true)}>Tentar novamente</Button>
      </div>}
      {app.erroLocal && <p role="alert" className="mb-4 rounded-lg bg-card p-3 text-sm text-destructive">{app.erroLocal}</p>}
      {!app.carregando && !app.erro && app.itens.length === 0 && <p className="rounded-lg bg-card p-4">Nenhum utensílio encontrado.</p>}
      <ul className="space-y-3">
        {app.itens.map((item) => {
          const conflito = app.conflitos[item.linha];
          return <li key={item.linha} className="rounded-lg border border-border bg-card p-4 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label htmlFor={`utensilio-${item.linha}`} className="min-w-0 flex-1 break-words text-sm font-semibold uppercase text-foreground">{item.produto.toLocaleUpperCase("pt-BR")}</label>
              <div className="flex shrink-0 items-center gap-2">
                <Button size="icon" aria-label={`Diminuir ${item.produto}`} onClick={() => app.alterar(item.linha, Math.max(0, item.quantidade - 1))}><Minus /></Button>
                <input id={`utensilio-${item.linha}`} aria-label={`Quantidade de ${item.produto}`} type="number" inputMode="numeric" min={0} step={1}
                  value={valorCampo(item.quantidade)}
                  onFocus={() => app.focar(item.linha)} onBlur={app.desfocar}
                  onChange={(e) => { if (e.target.value === "") app.alterar(item.linha, 0); else if (/^\d+$/.test(e.target.value)) app.alterar(item.linha, Number(e.target.value)); }}
                  onKeyDown={(e) => { if (["e", "E", "+", "-", ".", ","].includes(e.key)) e.preventDefault(); }}
                  className="h-10 w-20 rounded-lg border border-input bg-secondary px-1 text-center text-lg font-bold text-foreground outline-none focus:ring-2 focus:ring-ring" />
                <Button size="icon" aria-label={`Aumentar ${item.produto}`} onClick={() => app.alterar(item.linha, item.quantidade + 1)}><Plus /></Button>
              </div>
            </div>
            {conflito && <div role="alert" className="mt-3 border-t border-border pt-3 text-sm">
              <p className="font-bold text-destructive">{conflito.removido ? "O produto desta linha foi removido ou substituído na planilha. Sua cópia não foi apagada." : `Este item mudou na planilha para ${conflito.quantidade}. Sua quantidade foi mantida até você escolher.`}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => app.resolver(item.linha, false)}>Usar planilha</Button>
                {!conflito.removido && <Button onClick={() => app.resolver(item.linha, true)}>Manter minha quantidade</Button>}
              </div>
            </div>}
          </li>;
        })}
      </ul>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card px-4 py-3">
        <div className="mx-auto max-w-2xl">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-3">
            <Button className="h-11 px-2" disabled={app.salvando || app.carregando || pendentes === 0} onClick={() => void app.salvar()}><Save />{app.salvando ? "SALVANDO…" : "SALVAR"}</Button>
            <Button asChild variant="secondary" className="h-11 px-2" >
              <a href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp(app.itens))}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar contagem no WhatsApp"><Share2 />WHATSAPP</a>
            </Button>
            <Button className="h-11 bg-red-600 px-4 font-extrabold text-white hover:bg-red-700" onClick={abrirPerdas} aria-label="Abrir relatório de perdas">PERDAS</Button>
          </div>
        </div>
      </footer>
    </main>
  );
}