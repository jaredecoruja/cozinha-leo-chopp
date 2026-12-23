import { z } from "zod";
import { paraIso } from "./contagem-model";

export const PLANILHA_UTENSILIOS = "1x4nfaiX-qwyT72MRLZiucjszCj865StoEbEXE35Cx8s";
export const ABA_UTENSILIOS = "'CONTAGEM UTENCILIOS'";
export const ESPERA_SALVAMENTO = 800;
export const INTERVALO_LEITURA = 5000;
export const CHAVE_UTENSILIOS = "cozinha-leo-chopp-utensilios-v1";
export type Utensilio = { linha: number; produto: string; quantidade: number };
export type DadosUtensilios = { itens: Utensilio[]; ultimaModificacao: string };
export type EdicaoUtensilio = { quantidade: number; anterior: number; produto: string };
export type ConflitoUtensilio = { quantidade: number; produto: string; removido?: boolean };
export const quantidadeSchema = z.number().int().nonnegative().safe();
export const linhaSchema = z.number().int().min(2).max(1000);
export const alteracaoSchema = z.object({
  linha: linhaSchema,
  produto: z.string().min(1),
  quantidade: quantidadeSchema,
  anterior: quantidadeSchema,
});
export const dadosSchema = z.object({
  itens: z.array(z.object({ linha: linhaSchema, produto: z.string(), quantidade: quantidadeSchema })).max(999),
  ultimaModificacao: z.string(),
});

// A planilha é compartilhada com o app do bar; na cozinha só aparecem os itens dela.
// A linha original de cada item é mantida, então o salvamento continua célula a célula.
const ITENS_COZINHA = new Set([
  "GARFOS",
  "FACAS",
  "COLHERES",
  "PRATOS (SOBREMESA)",
  "PRATOS MEDIOS",
  "PRATOS GRANDES",
  "COLHERES PEQUENAS",
]);

export function ehItemCozinha(produto: string): boolean {
  const normalizado = produto
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("pt-BR");
  return ITENS_COZINHA.has(normalizado);
}

export function lerUtensilios(valores: (string | number)[][]): DadosUtensilios {
  const itens: Utensilio[] = [];
  valores.forEach((celulas, indice) => {
    const produto = String(celulas[0] ?? "").trim();
    if (!produto || produto.toLocaleUpperCase("pt-BR") === "TOTAL") return;
    if (!ehItemCozinha(produto)) return;
    const quantidade = celulas[1] === "" || celulas[1] === undefined ? 0 : Number(celulas[1]);
    if (!quantidadeSchema.safeParse(quantidade).success) throw new Error(`Quantidade inválida na linha ${indice + 2}: ${produto}. Use um inteiro maior ou igual a zero.`);
    itens.push({ linha: indice + 2, produto, quantidade });
  });
  // Última modificação fica em D2 (coluna C é PERDAS); C2 antigo só como
  // transição se ainda tiver uma data.
  const celulaD2 = valores[0]?.[3];
  const celulaC2 = valores[0]?.[2];
  const fallbackC2 = typeof celulaC2 === "string" && /\d{1,2}\/\d{1,2}\/\d{4}/.test(celulaC2) ? celulaC2 : undefined;
  return { itens, ultimaModificacao: paraIso(celulaD2 || fallbackC2) };
}

export function detectarAlteracaoExterna(anterior: DadosUtensilios | undefined, atual: DadosUtensilios): boolean {
  if (!anterior || anterior.ultimaModificacao !== atual.ultimaModificacao) return false;
  return JSON.stringify(anterior.itens) !== JSON.stringify(atual.itens);
}

export function encontrarConflitos(atual: DadosUtensilios, edicoes: Record<number, EdicaoUtensilio>, focada: number | null = null, anterior?: DadosUtensilios): Record<number, ConflitoUtensilio> {
  const conflitos: Record<number, ConflitoUtensilio> = {};
  for (const [linhaTexto, edicao] of Object.entries(edicoes)) {
    const linha = Number(linhaTexto);
    const item = atual.itens.find((i) => i.linha === linha);
    if (!item || item.produto !== edicao.produto) conflitos[linha] = { quantidade: item?.quantidade ?? 0, produto: item?.produto ?? edicao.produto, removido: true };
    else if (item.quantidade !== edicao.anterior && item.quantidade !== edicao.quantidade) conflitos[linha] = { quantidade: item.quantidade, produto: item.produto };
  }
  if (focada !== null && !edicoes[focada]) {
    const antes = anterior?.itens.find((i) => i.linha === focada);
    const item = atual.itens.find((i) => i.linha === focada);
    if (antes && item && antes.quantidade !== item.quantidade) conflitos[focada] = { quantidade: item.quantidade, produto: item.produto };
  }
  return conflitos;
}

// ---- PERDAS -------------------------------------------------------------
// Histórico na aba HISTORICO PERDAS (A:G = DATA/HORA | ITEM | LINHA |
// ANTERIOR | NOVA | PERDA | MÊS). DATA/HORA é texto "dd/MM/yyyy HH:mm:ss" e
// MÊS é texto "AAAA-MM", sempre em America/Sao_Paulo. Na cozinha só as
// linhas 18–24 entram; a coluna C da contagem é fórmula da planilha e o app
// nunca escreve nela.
export const ABA_HISTORICO_PERDAS = "'HISTORICO PERDAS'";
export const LINHA_INICIAL_COZINHA = 18;
export const LINHA_FINAL_COZINHA = 24;
export const JANELA_CORRECAO_MS = 2 * 60_000;

export function ehLinhaCozinha(linha: number): boolean {
  return linha >= LINHA_INICIAL_COZINHA && linha <= LINHA_FINAL_COZINHA;
}

export type EventoPerda = {
  /** Linha do evento dentro da aba HISTORICO PERDAS. */
  linhaHistorico: number;
  dataHora: string;
  item: string;
  linha: number;
  anterior: number;
  nova: number;
  perda: number;
  mes: string;
  /** Instante do evento em ms (epoch), para a janela de correção. */
  instante: number;
};

export type AlteracaoQuantidade = { item: string; linha: number; anterior: number; nova: number };

export function calcularPerda(anterior: number, nova: number): number {
  return Math.max(anterior - nova, 0);
}

const formatoPartesSP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

function partesSP(agora: Date): Record<string, string> {
  const partes: Record<string, string> = {};
  for (const parte of formatoPartesSP.formatToParts(agora)) partes[parte.type] = parte.value;
  // Alguns ambientes devolvem "24" para meia-noite com hour12: false.
  if (partes.hour === "24") partes.hour = "00";
  return partes;
}

export function formatarDataHoraPerda(agora: Date): { dataHora: string; mes: string } {
  const p = partesSP(agora);
  return {
    dataHora: `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`,
    mes: `${p.year}-${p.month}`,
  };
}

export function mesAtualSP(agora = new Date()): string {
  return formatarDataHoraPerda(agora).mes;
}

export function mesValido(mes: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}

/** Aceita texto "dd/MM/yyyy HH:mm:ss" ou serial da planilha; devolve ms ou null. */
export function instanteDeDataHoraPerda(valor: string | number | undefined): number | null {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    const iso = paraIso(valor);
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof valor !== "string") return null;
  const m = valor.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ ,]+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, d, mes, a, h = "00", mi = "00", s = "00"] = m;
  // America/Sao_Paulo é UTC-3 (sem horário de verão desde 2019).
  return Date.UTC(Number(a), Number(mes) - 1, Number(d), Number(h) + 3, Number(mi), Number(s));
}

/** Normaliza a coluna MÊS (texto "AAAA-MM" ou serial) para "AAAA-MM". */
export function mesDeValor(valor: string | number | undefined, dataHora?: string | number): string {
  if (typeof valor === "string" && mesValido(valor.trim())) return valor.trim();
  const instante = instanteDeDataHoraPerda(valor) ?? instanteDeDataHoraPerda(dataHora);
  return instante === null ? "" : mesAtualSP(new Date(instante));
}

/** Lê A2:G da aba HISTORICO PERDAS; linhas vazias/inválidas são ignoradas. */
export function lerHistoricoPerdas(valores: (string | number)[][]): EventoPerda[] {
  const eventos: EventoPerda[] = [];
  valores.forEach((celulas, indice) => {
    const linha = Number(celulas[2]);
    const anterior = Number(celulas[3]);
    const nova = Number(celulas[4]);
    if (!Number.isSafeInteger(linha) || !Number.isFinite(anterior) || !Number.isFinite(nova)) return;
    if (celulas[2] === "" || celulas[2] === undefined) return;
    const instante = instanteDeDataHoraPerda(celulas[0]);
    eventos.push({
      linhaHistorico: indice + 2,
      dataHora: String(celulas[0] ?? ""),
      item: String(celulas[1] ?? "").trim(),
      linha,
      anterior,
      nova,
      perda: Number.isFinite(Number(celulas[5])) && celulas[5] !== "" && celulas[5] !== undefined
        ? Number(celulas[5])
        : calcularPerda(anterior, nova),
      mes: mesDeValor(celulas[6], celulas[0]),
      instante: instante ?? 0,
    });
  });
  return eventos;
}

export type DecisaoRegistroPerda =
  | { acao: "nenhuma" }
  | { acao: "atualizar" | "acrescentar"; linhaHistorico?: number; valores: (string | number)[]; evento: EventoPerda };

/**
 * Decide como registrar uma alteração de quantidade no histórico.
 * - Sem mudança de verdade: nada.
 * - Último evento da mesma linha há até 2 min: correção rápida — atualiza
 *   esse evento mantendo o ANTERIOR original (sem perda falsa de digitação).
 * - Evento idêntico (mesma linha, anterior e nova) e recente: não duplica
 *   (ex.: a própria gravação detectada por outro aparelho).
 * - Senão: acrescenta um evento novo. Perda é só a diferença negativa.
 */
export function decidirRegistroPerda(
  historico: EventoPerda[],
  alteracao: AlteracaoQuantidade,
  agora: Date,
): DecisaoRegistroPerda {
  const { item, linha, anterior, nova } = alteracao;
  if (anterior === nova) return { acao: "nenhuma" };
  const { dataHora, mes } = formatarDataHoraPerda(agora);
  const ultimo = [...historico].reverse().find((evento) => evento.linha === linha);
  const recente = ultimo !== undefined && ultimo.instante > 0
    && agora.getTime() - ultimo.instante <= JANELA_CORRECAO_MS
    && agora.getTime() - ultimo.instante >= -JANELA_CORRECAO_MS;
  if (ultimo && recente && ultimo.anterior === anterior && ultimo.nova === nova) {
    return { acao: "nenhuma" };
  }
  if (ultimo && recente) {
    const perda = calcularPerda(ultimo.anterior, nova);
    const evento: EventoPerda = {
      linhaHistorico: ultimo.linhaHistorico,
      dataHora, item: ultimo.item || item, linha,
      anterior: ultimo.anterior, nova, perda, mes, instante: agora.getTime(),
    };
    return {
      acao: "atualizar",
      linhaHistorico: ultimo.linhaHistorico,
      // Apóstrofo inicial força texto na planilha (USER_ENTERED não converte
      // "23/12/2026 11:07:15" nem "2026-12" em data serial).
      valores: [`'${dataHora}`, evento.item, linha, evento.anterior, nova, perda, `'${mes}`],
      evento,
    };
  }
  const perda = calcularPerda(anterior, nova);
  const evento: EventoPerda = {
    linhaHistorico: 0, dataHora, item, linha, anterior, nova, perda, mes,
    instante: agora.getTime(),
  };
  return {
    acao: "acrescentar",
    valores: [`'${dataHora}`, item, linha, anterior, nova, perda, `'${mes}`],
    evento,
  };
}

export type ItemRelatorioPerdas = { linha: number; produto: string; perda: number };

/** Soma as perdas por item entre os meses (inclusive), na ordem dos itens. */
export function agregarPerdas(
  historico: EventoPerda[],
  itens: Utensilio[],
  mesInicial: string,
  mesFinal: string,
): { itens: ItemRelatorioPerdas[]; total: number } {
  const somas = new Map<number, number>();
  for (const evento of historico) {
    if (!evento.mes || evento.mes < mesInicial || evento.mes > mesFinal) continue;
    somas.set(evento.linha, (somas.get(evento.linha) ?? 0) + evento.perda);
  }
  const resultado = itens.map((item) => ({
    linha: item.linha,
    produto: item.produto,
    perda: somas.get(item.linha) ?? 0,
  }));
  return { itens: resultado, total: resultado.reduce((total, item) => total + item.perda, 0) };
}

export function valorCampo(quantidade: number): string { return quantidade === 0 ? "" : String(quantidade); }
export function totalUnidades(itens: Utensilio[]): number { return itens.reduce((total, item) => total + item.quantidade, 0); }
export function textoWhatsApp(itens: Utensilio[], agora = new Date()): string {
  const data = agora.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return `UTENSÍLIOS - CONTAGEM\nData: ${data}\n\n${itens.map((i) => `${i.produto.toLocaleUpperCase("pt-BR")}: ${i.quantidade}`).join("\n")}`;
}

function mesParaTexto(mes: string): string {
  const [ano, numero] = mes.split("-");
  return numero && ano ? `${numero}/${ano}` : mes;
}

export function textoWhatsAppPerdas(
  relatorio: { itens: ItemRelatorioPerdas[]; total: number },
  mesInicial: string,
  mesFinal: string,
): string {
  const periodo = mesInicial === mesFinal
    ? mesParaTexto(mesInicial)
    : `${mesParaTexto(mesInicial)} a ${mesParaTexto(mesFinal)}`;
  const comPerda = relatorio.itens.filter((item) => item.perda > 0);
  if (comPerda.length === 0) {
    return `PERDAS\nPeríodo: ${periodo}\n\nNenhuma perda no período.\n\nTOTAL: ${relatorio.total}`;
  }
  return `PERDAS\nPeríodo: ${periodo}\n\n${comPerda.map((item) => `${item.produto.toLocaleUpperCase("pt-BR")}: ${item.perda}`).join("\n")}\n\nTOTAL: ${relatorio.total}`;
}