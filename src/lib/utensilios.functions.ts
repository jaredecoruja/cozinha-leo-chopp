import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { paraTextoPlanilha, paraIso } from "./contagem-model";
import {
  ABA_UTENSILIOS, PLANILHA_UTENSILIOS, alteracaoSchema, dadosSchema,
  detectarAlteracaoExterna, lerUtensilios, type DadosUtensilios,
} from "./utensilios-model";

export const getUtensilios = createServerFn({ method: "POST" })
  .inputValidator((input: { anterior?: DadosUtensilios }) => z.object({ anterior: dadosSchema.optional() }).parse(input))
  .handler(async ({ data }) => {
    const { lerFaixa, escreverFaixas } = await import("./contagem.server");
    const atual = lerUtensilios(await lerFaixa(`${ABA_UTENSILIOS}!A2:D1000`, PLANILHA_UTENSILIOS));
    if (detectarAlteracaoExterna(data.anterior, atual)) {
      const agora = new Date();
      await escreverFaixas([{ range: `${ABA_UTENSILIOS}!D2`, values: [[paraTextoPlanilha(agora)]] }], PLANILHA_UTENSILIOS);
      atual.ultimaModificacao = paraIso(paraTextoPlanilha(agora));
    }
    return atual;
  });

export const salvarUtensilios = createServerFn({ method: "POST" })
  .inputValidator((input: { alteracoes: z.infer<typeof alteracaoSchema>[] }) => {
    const data = z.object({ alteracoes: z.array(alteracaoSchema).min(1).max(999) }).parse(input);
    if (new Set(data.alteracoes.map((i) => i.linha)).size !== data.alteracoes.length) throw new Error("Linha repetida no salvamento.");
    return data;
  })
  .handler(async ({ data }) => {
    const { lerFaixa, escreverFaixas } = await import("./contagem.server");
    const atual = lerUtensilios(await lerFaixa(`${ABA_UTENSILIOS}!A2:D1000`, PLANILHA_UTENSILIOS));
    const conflitos: number[] = [];
    const salvas: number[] = [];
    const escritas: { range: string; values: (string | number)[][] }[] = [];
    for (const alteracao of data.alteracoes) {
      const item = atual.itens.find((i) => i.linha === alteracao.linha);
      if (!item || item.produto !== alteracao.produto) { conflitos.push(alteracao.linha); continue; }
      if (item.quantidade !== alteracao.anterior && item.quantidade !== alteracao.quantidade) { conflitos.push(item.linha); continue; }
      salvas.push(item.linha);
      if (item.quantidade === alteracao.quantidade) continue;
      escritas.push({ range: `${ABA_UTENSILIOS}!B${item.linha}`, values: [[alteracao.quantidade]] });
      item.quantidade = alteracao.quantidade;
    }
    if (escritas.length) {
      const agora = new Date();
      escritas.push({ range: `${ABA_UTENSILIOS}!D2`, values: [[paraTextoPlanilha(agora)]] });
      await escreverFaixas(escritas, PLANILHA_UTENSILIOS);
      atual.ultimaModificacao = paraIso(paraTextoPlanilha(agora));
    }
    return { atual, salvas, conflitos };
  });