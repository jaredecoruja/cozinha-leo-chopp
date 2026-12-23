import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getUtensilios, salvarUtensilios } from "@/lib/utensilios.functions";
import { CHAVE_UTENSILIOS, ESPERA_SALVAMENTO, INTERVALO_LEITURA, dadosSchema, alteracaoSchema, encontrarConflitos, ehItemCozinha, type DadosUtensilios, type EdicaoUtensilio, type ConflitoUtensilio } from "@/lib/utensilios-model";

type Estado = {
  dados: DadosUtensilios;
  edicoes: Record<number, EdicaoUtensilio>;
  conflitos: Record<number, ConflitoUtensilio>;
  status: string;
  erro: string;
  erroLocal: string;
  carregando: boolean;
  salvando: boolean;
};
const vazio: Estado = { dados: { itens: [], ultimaModificacao: "" }, edicoes: {}, conflitos: {}, status: "Carregando utensílios…", erro: "", erroLocal: "", carregando: true, salvando: false };

export function useUtensilios() {
  const ler = useServerFn(getUtensilios);
  const gravar = useServerFn(salvarUtensilios);
  const [estado, setEstado] = useState<Estado>(vazio);
  const ref = useRef(estado);
  const ocupado = useRef(false);
  const montado = useRef(false);
  const baseline = useRef<DadosUtensilios | undefined>(undefined);
  const focada = useRef<number | null>(null);
  const focoValor = useRef<EdicaoUtensilio | null>(null);
  const proximaLeitura = useRef(0);
  // Primeira leitura só estabelece a baseline: não registra perda de
  // alteração externa detectada nela.
  const primeiraCarga = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const salvarRef = useRef<() => Promise<void>>(async () => {});

  const publicar = useCallback((proximo: Estado) => {
    ref.current = proximo;
    try {
      localStorage.setItem(CHAVE_UTENSILIOS, JSON.stringify({ dados: proximo.dados, edicoes: proximo.edicoes, conflitos: proximo.conflitos }));
      proximo.erroLocal = "";
    } catch { proximo.erroLocal = "Não foi possível guardar a cópia neste aparelho. Não feche a página com alterações pendentes."; }
    if (montado.current) setEstado({ ...proximo });
  }, []);

  const falhar = useCallback((erro: unknown) => {
    const mensagem = erro instanceof Error ? erro.message : "Não foi possível acessar a planilha.";
    proximaLeitura.current = /\[(400|401|403|404)\]/.test(mensagem) ? Infinity : Date.now() + (/\[429\]/.test(mensagem) ? 60_000 : 10_000);
    publicar({ ...ref.current, carregando: false, salvando: false, status: "Cópia mantida neste aparelho", erro: mensagem });
  }, [publicar]);

  const atualizar = useCallback(async (forcar = false) => {
    if (ocupado.current || (!forcar && Date.now() < proximaLeitura.current)) return;
    ocupado.current = true;
    try {
      const antes = baseline.current;
      const dados = await ler({ data: { ...(antes ? { anterior: antes } : {}), primeiraCarga: primeiraCarga.current } });
      primeiraCarga.current = false;
      const atual = ref.current;
      const novos = encontrarConflitos(dados, atual.edicoes, focada.current, antes);
      const edicoes = { ...atual.edicoes };
      if (focada.current !== null && novos[focada.current] && !edicoes[focada.current] && focoValor.current) edicoes[focada.current] = focoValor.current;
      // Keep conflicts visible until the user explicitly chooses a version.
      const conflitos = { ...atual.conflitos, ...novos };
      for (const item of dados.itens) {
        const edicao = edicoes[item.linha];
        if (edicao && item.quantidade === edicao.quantidade && item.produto === edicao.produto) { delete edicoes[item.linha]; delete conflitos[item.linha]; }
      }
      baseline.current = dados;
      proximaLeitura.current = 0;
      publicar({ ...atual, dados, edicoes, conflitos, carregando: false, erro: "", status: Object.keys(edicoes).length ? "Alterações pendentes" : "Planilha atualizada" });
      if (Object.keys(edicoes).some((linha) => !conflitos[Number(linha)])) {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => { void salvarRef.current(); }, ESPERA_SALVAMENTO);
      }
    } catch (erro) { falhar(erro); }
    finally { ocupado.current = false; }
  }, [ler, publicar, falhar]);

  const salvar = useCallback(async () => {
    if (ocupado.current) { timer.current = setTimeout(() => { void salvar(); }, ESPERA_SALVAMENTO); return; }
    const antes = ref.current;
    const alteracoes = Object.entries(antes.edicoes).filter(([linha]) => !antes.conflitos[Number(linha)]).map(([linha, edicao]) => ({ linha: Number(linha), ...edicao }));
    if (!alteracoes.length) return;
    ocupado.current = true;
    publicar({ ...antes, salvando: true, status: "Salvando…" });
    try {
      const resultado = await gravar({ data: { alteracoes } });
      const atual = ref.current;
      const edicoes = { ...atual.edicoes };
      const conflitos = { ...atual.conflitos };
      for (const linha of resultado.salvas) {
        const enviada = alteracoes.find((a) => a.linha === linha);
        const edicao = edicoes[linha];
        if (enviada && edicao?.quantidade === enviada.quantidade) { delete edicoes[linha]; delete conflitos[linha]; }
        else if (edicao && enviada) edicoes[linha] = { ...edicao, anterior: enviada.quantidade };
      }
      for (const linha of resultado.conflitos) {
        const item = resultado.atual.itens.find((i) => i.linha === linha);
        conflitos[linha] = { quantidade: item?.quantidade ?? 0, produto: item?.produto ?? "Item removido", removido: !item || item.produto !== edicoes[linha]?.produto };
      }
      baseline.current = resultado.atual;
      publicar({ ...atual, dados: resultado.atual, edicoes, conflitos, salvando: false, erro: "", status: resultado.conflitos.length ? "Há alterações que precisam da sua escolha" : "Salvo na planilha" });
      if (Object.keys(edicoes).some((linha) => !conflitos[Number(linha)])) timer.current = setTimeout(() => { void salvar(); }, ESPERA_SALVAMENTO);
    } catch (erro) { falhar(erro); }
    finally { ocupado.current = false; }
  }, [gravar, publicar, falhar]);

  useEffect(() => { salvarRef.current = salvar; }, [salvar]);

  useEffect(() => {
    montado.current = true;
    try {
      const raw = localStorage.getItem(CHAVE_UTENSILIOS);
      if (raw) {
        const copia = JSON.parse(raw);
        const dadosBrutos = dadosSchema.parse(copia.dados);
        const dados = { ...dadosBrutos, itens: dadosBrutos.itens.filter((item) => ehItemCozinha(item.produto)) };
        const edicoes: Record<number, EdicaoUtensilio> = {};
        for (const [linha, edicao] of Object.entries(copia.edicoes ?? {})) {
          const validada = alteracaoSchema.parse({ ...(edicao as object), linha: Number(linha) });
          if (ehItemCozinha(validada.produto)) edicoes[validada.linha] = validada;
        }
        baseline.current = dados;
        publicar({ ...vazio, dados, edicoes, conflitos: copia.conflitos ?? {}, status: "Cópia recuperada neste aparelho" });
      }
    } catch { publicar({ ...ref.current, erroLocal: "Não foi possível recuperar a cópia anterior." }); }
    void atualizar();
    const interval = setInterval(() => { if (document.visibilityState === "visible") void atualizar(); }, INTERVALO_LEITURA);
    const aoFocar = () => { if (document.visibilityState === "visible") void atualizar(); };
    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoFocar);
    return () => {
      montado.current = false;
      clearInterval(interval);
      clearTimeout(timer.current);
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoFocar);
    };
  }, [atualizar, publicar]);

  const alterar = (linha: number, quantidade: number) => {
    const atual = ref.current;
    const item = atual.dados.itens.find((i) => i.linha === linha);
    if (!item || !Number.isSafeInteger(quantidade) || quantidade < 0) return;
    const anterior = atual.edicoes[linha]?.anterior ?? (focada.current === linha ? focoValor.current?.anterior : undefined) ?? item.quantidade;
    publicar({ ...atual, edicoes: { ...atual.edicoes, [linha]: { quantidade, anterior, produto: item.produto } }, status: "Alteração guardada neste aparelho" });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void salvar(); }, ESPERA_SALVAMENTO);
  };

  const resolver = (linha: number, manterMinha: boolean) => {
    const atual = ref.current;
    const edicoes = { ...atual.edicoes };
    const conflitos = { ...atual.conflitos };
    const conflito = conflitos[linha];
    const edicao = edicoes[linha];
    if (manterMinha && edicao && conflito && !conflito.removido) edicoes[linha] = { ...edicao, anterior: conflito.quantidade };
    else delete edicoes[linha];
    delete conflitos[linha];
    focada.current = null;
    focoValor.current = null;
    publicar({ ...atual, edicoes, conflitos, status: manterMinha ? "Alteração pendente" : "Valor da planilha escolhido" });
    if (manterMinha) { clearTimeout(timer.current); timer.current = setTimeout(() => { void salvar(); }, ESPERA_SALVAMENTO); }
  };

  const itens = estado.dados.itens.map((item) => ({ ...item, quantidade: estado.edicoes[item.linha]?.quantidade ?? item.quantidade }));
  // Show a pending item even if its original sheet row was removed or renamed.
  for (const [linha, edicao] of Object.entries(estado.edicoes)) {
    if (ehItemCozinha(edicao.produto) && !itens.some((i) => i.linha === Number(linha))) itens.push({ linha: Number(linha), produto: edicao.produto, quantidade: edicao.quantidade });
  }
  return { ...estado, itens, alterar, salvar, atualizar, resolver,
    focar: (linha: number) => {
      focada.current = linha;
      const item = ref.current.dados.itens.find((i) => i.linha === linha);
      focoValor.current = ref.current.edicoes[linha] ?? (item ? { produto: item.produto, anterior: item.quantidade, quantidade: item.quantidade } : null);
    }, desfocar: () => { focada.current = null; focoValor.current = null; },
  };
}