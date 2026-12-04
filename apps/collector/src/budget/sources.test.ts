import { describe, expect, it } from "vitest";
import { selectResource } from "./sources";
import { decimal, normalizeRecifeRow, validateRecifeColumns } from "./recife";
import { normalizeRecifeDetailedRow, validateRecifeDetailedColumns } from "./recife-detalhada";
import { normalizePeRow, validatePeColumns } from "./pe";

describe("fontes orçamentárias", () => {
  it("descobre o recurso pelo nome e ano, sem URL fixa", () => {
    const resource = { id: "1", name: "Despesa Funcional Programática - 2026", format: "CSV", url: "https://dados.recife.pe.gov.br/a.csv" };
    expect(selectResource("recife", 2026, [resource])).toEqual(resource);
    expect(() => selectResource("recife", 2026, [resource, resource])).toThrow();
    expect(() => selectResource("recife", 2026, [{ ...resource, url: "https://example.com/a.csv" }])).toThrow();
    expect(selectResource("pe-loa", 2026, [{ ...resource, name: "Despesa LOA 2026", format: ".csv", url: "https://dados.pe.gov.br/loa.csv" }]).id).toBe("1");
  });
  it("preserva precisão e distingue ausência de zero", () => {
    expect(decimal("123456789012345.6")).toBe("123456789012345.60");
    expect(decimal("0.0")).toBe("0.00");
    expect(decimal("")).toBeNull();
    expect(() => decimal("1,23")).toThrow();
  });
  it("valida período, colunas e códigos sem perder zeros à esquerda", () => {
    const row = { Ano: "2026", Mês: "1", "Código da Função": "04", "Código de Sub-função": "122", "Código de Programa": "0123", "Código da Ação": "0012", Ação: "Teste", "Código da Fonte": "0799", "Dotação Inicial": "1.0", "Dotação Atualizada": "2.0", Empenhado: "0.0", Liquidado: "0.0", Pago: "0.0" };
    validateRecifeColumns(Object.keys(row));
    expect(normalizeRecifeRow(row, 2026).actionCode).toBe("0012");
    expect(() => normalizeRecifeRow(row, 2025)).toThrow();
    expect(() => validateRecifeColumns(["Ano"])).toThrow();
  });
  it("mantém empenhos de exercícios anteriores sem classificá-los como restos a pagar", () => {
    const row = { numero_empenho: "2025NE000010", unidade_gestora: "Órgão", credor: "Não publicar", cd_nm_funcao: "04 - ADMINISTRAÇÃO", cd_nm_subfuncao: "122 - GERAL", cd_nm_prog: "0001 - PROGRAMA", cd_nm_acao: "0012 - AÇÃO", cd_nm_subacao: "0000 - OUTRAS", cd_ds_fonte_recurso: "0101 - FONTE", vlrempenhado: "0.0", vlrliquidado: "0.0", vlrtotalpago: "123.45" };
    validatePeColumns(Object.keys(row));
    const result = normalizePeRow(row);
    expect(result.commitmentYearHint).toBe(2025);
    expect(result.action.code).toBe("0012");
    expect(result.paid).toBe("123.45");
    expect(() => validatePeColumns(["numero_empenho"])).toThrow();
  });
  it("registra ausência de empenho em arquivos históricos sem descartar o ano", () => {
    const row = { numero_empenho: "", unidade_gestora: "Órgão", credor: "Não publicar", cd_nm_funcao: "04 - ADMINISTRAÇÃO", cd_nm_subfuncao: "122 - GERAL", cd_nm_prog: "0001 - PROGRAMA", cd_nm_acao: "0012 - AÇÃO", cd_nm_subacao: "0000 - OUTRAS", cd_ds_fonte_recurso: "0101 - FONTE", vlrempenhado: "10.0", vlrliquidado: "", vlrtotalpago: "0.0" };
    const result = normalizePeRow(row);
    expect(result.commitmentNumber).toBeNull();
    expect(result.commitmentYearHint).toBeNull();
    expect(result.liquidated).toBeNull();
  });
  it("normaliza a execução detalhada antiga do Recife sem dotação", () => {
    const row = {
      ano_movimentacao: "2015", mes_movimentacao: "3", orgao_codigo: "12", orgao_nome: "CTTU", funcao_codigo: "15", subfuncao_codigo: "451",
      programa_codigo: "1304", programa_nome: "MOBILIDADE URBANA", acao_codigo: "1563", acao_nome: "SISTEMA VIÁRIO",
      fonte_recurso_codigo: "0700", empenho_ano: "2014", empenho_numero: "00123", valor_empenhado: "100.5", valor_liquidado: "0.0", valor_pago: "",
      credor_nome: "Não publicar",
    };
    validateRecifeDetailedColumns(Object.keys(row));
    const result = normalizeRecifeDetailedRow(row, 2015);
    expect(result.month).toBe(3);
    expect(result.commitmentNumber).toBe("00123");
    expect(result.commitmentYearHint).toBe(2014);
    expect(result.paid).toBeNull();
    expect(() => normalizeRecifeDetailedRow(row, 2016)).toThrow();
    expect(() => validateRecifeDetailedColumns(["ano_movimentacao"])).toThrow();
  });
  it("aceita vírgula decimal do formato 2023 sem perder a validação estrita dos demais", () => {
    const row = {
      ano_movimentacao: "2023", mes_movimentacao: "1", orgao_codigo: "12", orgao_nome: "CTTU", funcao_codigo: "15", subfuncao_codigo: "451",
      programa_codigo: "1304", programa_nome: "MOBILIDADE URBANA", acao_codigo: "1563", acao_nome: "SISTEMA VIÁRIO",
      fonte_recurso_codigo: "0700", empenho_ano: "2022", empenho_numero: "00123", valor_empenhado: "16229,00", valor_liquidado: "1.234.567,89", valor_pago: "0,00",
      credor_nome: "Não publicar",
    };
    const result = normalizeRecifeDetailedRow(row, 2023);
    expect(result.committed).toBe("16229.00");
    expect(result.liquidated).toBe("1234567.89");
    expect(result.paid).toBe("0.00");
    expect(() => decimal("1,23")).toThrow();
  });
});
