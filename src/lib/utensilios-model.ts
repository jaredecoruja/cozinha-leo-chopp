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

export function valorCampo(quantidade: number): string { return quantidade === 0 ? "" : String(quantidade); }
export function totalUnidades(itens: Utensilio[]): number { return itens.reduce((total, item) => total + item.quantidade, 0); }
export function textoWhatsApp(itens: Utensilio[], agora = new Date()): string {
  const data = agora.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return `UTENSÍLIOS - CONTAGEM\nData: ${data}\n\n${itens.map((i) => `${i.produto.toLocaleUpperCase("pt-BR")}: ${i.quantidade}`).join("\n")}`;
}