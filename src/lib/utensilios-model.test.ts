import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PLANILHA_UTENSILIOS, ABA_UTENSILIOS, ESPERA_SALVAMENTO, INTERVALO_LEITURA, lerUtensilios, quantidadeSchema, linhaSchema, detectarAlteracaoExterna, encontrarConflitos, valorCampo, totalUnidades, textoWhatsApp } from "./utensilios-model";

describe("regras de utensílios", () => {
  it("usa a planilha compartilhada e a aba existente", () => {
    assert.equal(PLANILHA_UTENSILIOS, "1x4nfaiX-qwyT72MRLZiucjszCj865StoEbEXE35Cx8s");
    assert.equal(ABA_UTENSILIOS, "'CONTAGEM UTENCILIOS'");
  });
  it("ignora TOTAL sem deslocar as linhas reais e lê C2", () => {
    const dados = lerUtensilios([["GARFO", 3, "17/12/2026 18:30"], ["", ""], ["COLHER", ""], ["TOTAL", 3]]);
    assert.deepEqual(dados.itens, [{ linha: 2, produto: "GARFO", quantidade: 3 }, { linha: 4, produto: "COLHER", quantidade: 0 }]);
    assert.equal(dados.ultimaModificacao, "2026-12-17T21:30:00.000Z");
  });
  it("valida quantidade inteira maior ou igual a zero", () => {
    assert.equal(quantidadeSchema.safeParse(0).success, true);
    for (const valor of [-1, 1.5, Infinity, NaN]) assert.equal(quantidadeSchema.safeParse(valor).success, false);
  });
  it("valida linha inteira dentro da leitura A2:C1000", () => {
    assert.equal(linhaSchema.safeParse(2).success, true);
    assert.equal(linhaSchema.safeParse(1000).success, true);
    for (const linha of [1, 2.5, 1001]) assert.equal(linhaSchema.safeParse(linha).success, false);
  });
  it("mantém zero vazio e mostra um ao aumentar", () => {
    assert.equal(valorCampo(0), ""); assert.equal(valorCampo(1), "1");
    assert.equal(valorCampo(Math.max(0, 1 - 1)), "");
  });
  it("agrupa salvamento em 800ms e confere em 5 segundos", () => {
    assert.equal(ESPERA_SALVAMENTO, 800); assert.equal(INTERVALO_LEITURA, 5000);
  });
  it("registra mudança externa somente se C2 ainda não foi atualizado", () => {
    const antes = lerUtensilios([["GARFO", 3]]);
    const depois = lerUtensilios([["GARFO", 4]]);
    assert.equal(detectarAlteracaoExterna(antes, depois), true);
    assert.equal(detectarAlteracaoExterna(antes, antes), false);
    assert.equal(detectarAlteracaoExterna(undefined, depois), false);
    assert.equal(detectarAlteracaoExterna(antes, { ...depois, ultimaModificacao: "2026-12-17T21:30:00.000Z" }), false);
  });
  it("avisa conflito sem substituir edição local", () => {
    const atual = lerUtensilios([["GARFO", 7]]);
    assert.deepEqual(encontrarConflitos(atual, { 2: { quantidade: 5, anterior: 3, produto: "GARFO" } }), { 2: { quantidade: 7, produto: "GARFO" } });
    assert.deepEqual(encontrarConflitos(atual, { 2: { quantidade: 7, anterior: 3, produto: "GARFO" } }), {});
  });
  it("avisa mudança numa célula focada mesmo antes de digitar", () => {
    assert.deepEqual(encontrarConflitos(lerUtensilios([["GARFO", 7]]), {}, 2, lerUtensilios([["GARFO", 3]])), { 2: { quantidade: 7, produto: "GARFO" } });
  });
  it("impede salvar no lugar de um produto substituído", () => {
    assert.equal(encontrarConflitos(lerUtensilios([["COPO", 3]]), { 2: { quantidade: 5, anterior: 3, produto: "GARFO" } })[2]?.removido, true);
  });
  it("soma todas as unidades e compartilha a data de São Paulo", () => {
    const itens = lerUtensilios([["GARFO", 3], ["COLHER", 2]]).itens;
    assert.equal(totalUnidades(itens), 5);
    assert.equal(textoWhatsApp(itens, new Date("2026-12-18T01:00:00Z")), "UTENSÍLIOS - CONTAGEM\nData: 17/12/2026\n\nGARFO: 3\nCOLHER: 2\n\nTotal de unidades: 5");
  });
});