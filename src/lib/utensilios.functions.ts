import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { paraTextoPlanilha, paraIso } from "./contagem-model";
import {
  ABA_HISTORICO_PERDAS, ABA_UTENSILIOS, PLANILHA_UTENSILIOS, alteracaoSchema, dadosSchema,
  agregarPerdas, decidirRegistroPerda, detectarAlteracaoExterna, ehLinhaCozinha,
  lerHistoricoPerdas, lerUtensilios, mesValido,
  type AlteracaoQuantidade, type DadosUtensilios, type EventoPerda, type Utensilio,
} from "./utensilios-model";

/**
 * Registra alterações de quantidade no HISTORICO PERDAS (só linhas 18–24 da
 * cozinha), com coalescência de correção rápida em até 2 minutos. Nunca
 * lança: falhar aqui não pode impedir salvar a quantidade.
 */
async function registrarPerdas(alteracoes: AlteracaoQuantidade[]): Promise<void> {
  const daCozinha = alteracoes.filter(
    (alteracao) => ehLinhaCozinha(alteracao.linha) && alteracao.anterior !== alteracao.nova,
  );
  if (!daCozinha.length) return;
  try {
    const { lerFaixa, escreverFaixas, acrescentarLinha } = await import("./contagem.server");
    const historico = lerHistoricoPerdas(
      await lerFaixa(`${ABA_HISTORICO_PERDAS}!A2:G10000`, PLANILHA_UTENSILIOS),
    );
    for (const alteracao of daCozinha) {
      try {
        const decisao = decidirRegistroPerda(historico, alteracao, new Date());
        if (decisao.acao === "nenhuma") continue;
        if (decisao.acao === "atualizar" && decisao.linhaHistorico) {
          await escreverFaixas(
            [{ range: `${ABA_HISTORICO_PERDAS}!A${decisao.linhaHistorico}:G${decisao.linhaHistorico}`, values: [decisao.valores] }],
            PLANILHA_UTENSILIOS,
          );
          const indice = historico.findIndex((evento) => evento.linhaHistorico === decisao.linhaHistorico);
          if (indice >= 0) historico[indice] = decisao.evento;
        } else {
          await acrescentarLinha(`${ABA_HISTORICO_PERDAS}!A:G`, decisao.valores, PLANILHA_UTENSILIOS);
          historico.push({
            ...decisao.evento,
            linhaHistorico: Math.max(1, ...historico.map((evento) => evento.linhaHistorico)) + 1,
          });
        }
      } catch (erro) {
        console.error(
          `Falha ao registrar perda do item ${alteracao.item} (linha ${alteracao.linha}, ${alteracao.anterior} -> ${alteracao.nova}):`,
          erro,
        );
      }
    }
  } catch (erro) {
    console.error("Falha ao ler o HISTORICO PERDAS para registrar perdas:", erro);
  }
}

export const getUtensilios = createServerFn({ method: "POST" })
  .inputValidator((input: { anterior?: DadosUtensilios; primeiraCarga?: boolean }) =>
    z.object({ anterior: dadosSchema.optional(), primeiraCarga: z.boolean().optional() }).parse(input))
  .handler(async ({ data }) => {
    const { lerFaixa, escreverFaixas } = await import("./contagem.server");
    const atual = lerUtensilios(await lerFaixa(`${ABA_UTENSILIOS}!A2:D1000`, PLANILHA_UTENSILIOS));
    if (detectarAlteracaoExterna(data.anterior, atual)) {
      const agora = new Date();
      await escreverFaixas([{ range: `${ABA_UTENSILIOS}!D2`, values: [[paraTextoPlanilha(agora)]] }], PLANILHA_UTENSILIOS);
      atual.ultimaModificacao = paraIso(paraTextoPlanilha(agora));
      // Alteração feita direto na planilha (D2 não mudou): registra a perda
      // dos itens da cozinha. Na primeira carga nada é registrado (baseline)
      // e a própria gravação do app muda D2, então não é detectada aqui; a
      // idempotência de evento idêntico recente cobre outro aparelho.
      if (!data.primeiraCarga && data.anterior) {
        const alteracoes: AlteracaoQuantidade[] = [];
        for (const item of atual.itens) {
          if (!ehLinhaCozinha(item.linha)) continue;
          const antes = data.anterior.itens.find((i) => i.linha === item.linha);
          if (!antes || antes.produto !== item.produto) continue;
          if (antes.quantidade !== item.quantidade) {
            alteracoes.push({ item: item.produto, linha: item.linha, anterior: antes.quantidade, nova: item.quantidade });
          }
        }
        await registrarPerdas(alteracoes);
      }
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
    const realizadas: AlteracaoQuantidade[] = [];
    for (const alteracao of data.alteracoes) {
      const item = atual.itens.find((i) => i.linha === alteracao.linha);
      if (!item || item.produto !== alteracao.produto) { conflitos.push(alteracao.linha); continue; }
      if (item.quantidade !== alteracao.anterior && item.quantidade !== alteracao.quantidade) { conflitos.push(item.linha); continue; }
      salvas.push(item.linha);
      if (item.quantidade === alteracao.quantidade) continue;
      // Anterior é o valor que estava na planilha, lido agora no servidor.
      realizadas.push({ item: item.produto, linha: item.linha, anterior: item.quantidade, nova: alteracao.quantidade });
      escritas.push({ range: `${ABA_UTENSILIOS}!B${item.linha}`, values: [[alteracao.quantidade]] });
      item.quantidade = alteracao.quantidade;
    }
    if (escritas.length) {
      const agora = new Date();
      escritas.push({ range: `${ABA_UTENSILIOS}!D2`, values: [[paraTextoPlanilha(agora)]] });
      await escreverFaixas(escritas, PLANILHA_UTENSILIOS);
      atual.ultimaModificacao = paraIso(paraTextoPlanilha(agora));
      await registrarPerdas(realizadas);
    }
    return { atual, salvas, conflitos };
  });

export const getRelatorioPerdas = createServerFn({ method: "POST" })
  .inputValidator((input: { mesInicial: string; mesFinal: string }) => {
    const data = z.object({ mesInicial: z.string(), mesFinal: z.string() }).parse(input);
    if (!mesValido(data.mesInicial) || !mesValido(data.mesFinal)) {
      throw new Error("Informe os meses no formato AAAA-MM.");
    }
    if (data.mesInicial > data.mesFinal) {
      throw new Error("O mês inicial não pode ser depois do mês final.");
    }
    return data;
  })
  .handler(async ({ data }) => {
    const { lerFaixa } = await import("./contagem.server");
    let historico: EventoPerda[];
    let itens: Utensilio[];
    try {
      const [valoresItens, valoresHistorico] = await Promise.all([
        lerFaixa(`${ABA_UTENSILIOS}!A2:D1000`, PLANILHA_UTENSILIOS),
        lerFaixa(`${ABA_HISTORICO_PERDAS}!A2:G10000`, PLANILHA_UTENSILIOS),
      ]);
      itens = lerUtensilios(valoresItens).itens.filter((item) => ehLinhaCozinha(item.linha));
      historico = lerHistoricoPerdas(valoresHistorico);
    } catch (erro) {
      console.error("Falha ao ler o HISTORICO PERDAS para o relatório:", erro);
      throw new Error("Não foi possível ler o histórico de perdas na planilha. Tente novamente.");
    }
    const relatorio = agregarPerdas(historico, itens, data.mesInicial, data.mesFinal);
    return { ...relatorio, mesInicial: data.mesInicial, mesFinal: data.mesFinal };
  });
