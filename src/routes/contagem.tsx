import { KittyAccent } from "@/components/KittyAccent";
import { ClipboardList, Heart, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { criarRelatorio, getInsumos } from "@/lib/contagem.functions";
import { CampoQuantidade } from "@/components/CampoQuantidade";
import { normalizar } from "@/lib/texto";

export const Route = createFileRoute("/contagem")({
  head: () => ({
    meta: [
      { title: "Cozinha Leo Chopp — Contagem de insumos" },
      {
        name: "description",
        content:
          "Lance a contagem diária de insumos da cozinha e envie direto para a planilha base.",
      },
      { property: "og:title", content: "Cozinha Leo Chopp" },
      {
        property: "og:description",
        content: "Contagem rápida de insumos com envio automático para a planilha.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Contagem,
});

const CHAVE_RASCUNHO_CONTAGEM = "cozinha-leo-chopp-rascunho-contagem-v1";

function Contagem() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchInsumos = useServerFn(getInsumos);
  const enviar = useServerFn(criarRelatorio);

  const { data, isLoading, error } = useQuery({
    queryKey: ["insumos"],
    queryFn: () => fetchInsumos(),
  });

  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [responsavel, setResponsavel] = useState("");
  const [dataContagem, setDataContagem] = useState(hoje);
  const [observacoes, setObservacoes] = useState("");
  const [busca, setBusca] = useState("");
  const [quantidades, setQuantidades] = useState<Record<number, number>>({});
  const [recolhidos, setRecolhidos] = useState<Record<string, boolean>>({});
  const [pedirChaveAdm, setPedirChaveAdm] = useState(false);
  const [chaveAdm, setChaveAdm] = useState("");
  const [erroChaveAdm, setErroChaveAdm] = useState<string | null>(null);
  const [rascunhoCarregado, setRascunhoCarregado] = useState(false);
  const [statusRascunho, setStatusRascunho] = useState("Recuperando rascunho…");
  const [erroRascunho, setErroRascunho] = useState<string | null>(null);

  // Recupera a última contagem ainda não enviada antes de habilitar o salvamento automático.
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_RASCUNHO_CONTAGEM);
      if (salvo) {
        const rascunho = JSON.parse(salvo) as {
          responsavel?: string;
          dataContagem?: string;
          observacoes?: string;
          quantidades?: Record<string, number>;
        };
        setResponsavel(typeof rascunho.responsavel === "string" ? rascunho.responsavel : "");
        setDataContagem(
          typeof rascunho.dataContagem === "string"
            ? rascunho.dataContagem
            : new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
        );
        setObservacoes(typeof rascunho.observacoes === "string" ? rascunho.observacoes : "");
        setQuantidades(
          rascunho.quantidades && typeof rascunho.quantidades === "object"
            ? rascunho.quantidades
            : {},
        );
        setStatusRascunho("Rascunho recuperado");
      } else {
        setStatusRascunho("Salvamento automático ativo");
      }
    } catch {
      setErroRascunho("Não foi possível recuperar o rascunho salvo neste navegador.");
      setStatusRascunho("Falha ao recuperar rascunho");
    } finally {
      setRascunhoCarregado(true);
    }
  }, []);

  // Grava cada alteração no próprio dispositivo, sem depender do botão Enviar.
  useEffect(() => {
    if (!rascunhoCarregado) return;
    const temConteudo =
      responsavel.trim() !== "" ||
      dataContagem !== hoje ||
      observacoes.trim() !== "" ||
      Object.keys(quantidades).length > 0;
    try {
      if (temConteudo) {
        localStorage.setItem(
          CHAVE_RASCUNHO_CONTAGEM,
          JSON.stringify({ responsavel, dataContagem, observacoes, quantidades }),
        );
        setStatusRascunho("Rascunho salvo automaticamente");
      } else {
        localStorage.removeItem(CHAVE_RASCUNHO_CONTAGEM);
        setStatusRascunho("Salvamento automático ativo");
      }
      setErroRascunho(null);
    } catch {
      setErroRascunho("Não foi possível salvar neste navegador. Não feche a página até resolver.");
      setStatusRascunho("Falha ao salvar rascunho");
    }
  }, [rascunhoCarregado, responsavel, dataContagem, hoje, observacoes, quantidades]);

  const insumos = data?.insumos ?? [];
  const filtrados = useMemo(() => {
    const q = normalizar(busca.trim());
    if (!q) return insumos;
    return insumos.filter(
      (i) => normalizar(i.nome).includes(q) || normalizar(i.grupo).includes(q),
    );
  }, [insumos, busca]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, typeof filtrados>();
    for (const i of filtrados) {
      const lista = mapa.get(i.grupo) ?? [];
      lista.push(i);
      mapa.set(i.grupo, lista);
    }
    return [...mapa.entries()];
  }, [filtrados]);

  const lancados = Object.entries(quantidades).filter(([, v]) => v !== undefined);

  const mutation = useMutation({
    mutationFn: () =>
      enviar({
        data: {
          responsavel,
          observacoes,
          dataContagem,
          itens: lancados.map(([row, quantidade]) => ({ row: Number(row), quantidade })),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      localStorage.removeItem(CHAVE_RASCUNHO_CONTAGEM);
      setQuantidades({});
      setResponsavel("");
      setDataContagem(hoje);
      setObservacoes("");
      navigate({ to: "/relatorios" });
    },
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-32 pt-6">
      <Link to="/" className="link-voltar mb-4">← Início</Link>
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <KittyAccent />
          <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Cozinha Leo Chopp
          </h1>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            Contagem de insumos
          </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Link
            to="/relatorios"
            className="inline-flex items-center gap-2 rounded-lg border border-primary bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <ClipboardList className="size-4" /> Relatórios
          </Link>
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              setPedirChaveAdm(true);
              setErroChaveAdm(null);
            }}
            aria-label="Acessar administração"
            className="rounded-full border border-border bg-card px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground shadow-sm transition-colors hover:bg-secondary"
          >
            ADM
          </Button>
        </div>
      </header>

      <section className="painel-texto mt-6 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Responsável
            </span>
            <input
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
              placeholder="Seu nome"
              className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Data
            </span>
            <input
              type="date"
              value={dataContagem}
              onChange={(e) => setDataContagem(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-3 text-base text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
            Observações
          </span>
          <textarea
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            rows={2}
            placeholder="Opcional"
            className="mt-1 w-full resize-none rounded-lg border border-input bg-card px-3 py-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
          />
        </label>
      </section>

      <div className="painel-texto mt-4 p-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar insumo…"
          className="w-full rounded-lg border border-input bg-card px-3 py-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
        />
      </div>

      {isLoading && <p className="mt-6 text-sm text-muted-foreground">Carregando insumos…</p>}
      {error && (
        <p className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground">
          Não foi possível ler a planilha: {(error as Error).message}
        </p>
      )}

      <div className="mt-4 space-y-5">
        {grupos.map(([grupo, itens]) => {
          const aberto = !recolhidos[grupo];
          const lancadosGrupo = itens.filter((i) => quantidades[i.row] !== undefined).length;
          return (
            <section key={grupo}>
              <Button variant="ghost"
                type="button"
                aria-expanded={aberto}
                onClick={() => setRecolhidos((a) => ({ ...a, [grupo]: aberto }))}
                className="kitty-group sticky top-0 z-10 flex w-full items-center gap-2 border-y border-primary bg-primary px-4 py-3 text-left text-sm font-bold uppercase tracking-[0.12em] text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className={`text-xs transition-transform ${aberto ? "rotate-90" : ""}`}>▶</span>
                <Heart className="size-4 shrink-0" /><span className="min-w-0">{grupo}</span>
                <span className="ml-auto shrink-0 text-xs font-semibold normal-case tracking-normal text-primary-foreground">
                  {lancadosGrupo > 0 ? `${lancadosGrupo} lançado(s) · ` : ""}
                  {itens.length} itens
                </span>
              </Button>
              {aberto && (
                <ul className="divide-y divide-border overflow-hidden rounded-b-2xl border-x border-b border-border bg-card">
                  {itens.map((insumo) => (
                    <li
                      key={insumo.row}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <span className="text-sm font-semibold text-foreground">{insumo.nome}</span>
                      <CampoQuantidade
                        valor={quantidades[insumo.row]}
                        onChange={(v) =>
                          setQuantidades((atual) => {
                            const proximo = { ...atual };
                            if (v === null) delete proximo[insumo.row];
                            else proximo[insumo.row] = v;
                            return proximo;
                          })
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {pedirChaveAdm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-overlay/60 p-4">
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-5">
            <h2 className="text-lg font-bold">Acesso ADM</h2>
            <p className="mt-1 text-sm text-muted-foreground">Informe a chave de acesso.</p>
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              value={chaveAdm}
              onChange={(e) => setChaveAdm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (chaveAdm !== "0000") return setErroChaveAdm("Chave inválida.");
                  sessionStorage.setItem("cozinha-leo-chopp-acesso-adm", "1");
                  navigate({ to: "/relatorios" });
                }
              }}
              className="mt-3 w-full rounded-lg border border-input bg-secondary px-3 py-3 text-center text-lg tracking-[0.5em] outline-none focus:ring-2 focus:ring-ring"
            />
            {erroChaveAdm && <p className="mt-2 text-sm text-destructive">{erroChaveAdm}</p>}
            <div className="mt-4 flex gap-2">
              <Button variant="ghost"
                onClick={() => {
                  setPedirChaveAdm(false);
                  setChaveAdm("");
                }}
                className="flex-1 rounded-lg border border-border px-4 py-3 text-sm font-semibold"
              >
                Cancelar
              </Button>
              <Button variant="ghost"
                onClick={() => {
                  if (chaveAdm !== "0000") return setErroChaveAdm("Chave inválida.");
                  sessionStorage.setItem("cozinha-leo-chopp-acesso-adm", "1");
                  navigate({ to: "/relatorios" });
                }}
                className="flex-1 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
              >
                Entrar
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto mb-2 max-w-2xl">
          <p className="text-[11px] font-medium text-muted-foreground" role="status" aria-live="polite">
            {statusRascunho}
          </p>
          {erroRascunho && <p className="mt-1 text-xs text-destructive">{erroRascunho}</p>}
        </div>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <span className="text-sm font-medium text-foreground">
            {lancados.length} {lancados.length === 1 ? "item" : "itens"}
          </span>
          <Button variant="ghost"
            disabled={mutation.isPending || !responsavel.trim() || lancados.length === 0}
            onClick={() => mutation.mutate()}
            className="ml-auto rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
          >
            <Send className="size-4" />{mutation.isPending ? "Enviando…" : "Enviar contagem"}
          </Button>
        </div>
        {mutation.error && (
          <p className="mx-auto mt-2 max-w-2xl text-sm text-destructive">
            {(mutation.error as Error).message}
          </p>
        )}
      </div>
    </main>
  );
}
