// Recife 2011-2023 official detailed execution: one row per empenho movement.
// There are no dotação columns in this format; creditor identities stay only
// in the restricted raw file and are never copied to the database.
import { decimal } from "./recife";

// 2023 writes monetary values with a comma decimal separator; 2011-2022 use
// dots. Both are official spellings of the same field, so both are accepted
// after normalization, and anything else still fails validation.
const monetary = (value: string) => {
  const input = value.trim();
  if (!input) return null;
  const normalized = input.includes(",") ? input.replace(/\./g, "").replace(",", ".") : input;
  return decimal(normalized);
};

const columns = [
  "ano_movimentacao", "mes_movimentacao", "orgao_codigo", "orgao_nome", "funcao_codigo",
  "subfuncao_codigo", "programa_codigo", "programa_nome", "acao_codigo", "acao_nome",
  "fonte_recurso_codigo", "empenho_ano", "empenho_numero", "valor_empenhado", "valor_liquidado", "valor_pago",
] as const;

export function validateRecifeDetailedColumns(headers: string[]) {
  const missing = columns.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`Colunas ausentes na execução detalhada do Recife: ${missing.join(", ")}`);
}

export function normalizeRecifeDetailedRow(row: Record<string, string>, expectedYear: number) {
  const year = Number(row.ano_movimentacao?.trim());
  const month = Number(row.mes_movimentacao?.trim());
  if (year !== expectedYear || !Number.isInteger(month) || month < 1 || month > 12) throw new Error("Ano ou mês inválido na execução detalhada do Recife");
  const text = (name: string) => row[name]?.trim() || null;
  const commitmentYear = Number(row.empenho_ano?.trim());
  return {
    year, month,
    agencyCode: text("orgao_codigo"), agencyName: text("orgao_nome"),
    functionCode: text("funcao_codigo"), subfunctionCode: text("subfuncao_codigo"),
    programCode: text("programa_codigo"), programName: text("programa_nome"),
    actionCode: text("acao_codigo"), actionTitle: text("acao_nome"),
    fundingCode: text("fonte_recurso_codigo"),
    commitmentNumber: text("empenho_numero"),
    // The empenho year is a hint of origin, not a classification of restos a pagar.
    commitmentYearHint: Number.isInteger(commitmentYear) && commitmentYear >= 2000 && commitmentYear <= 2100 ? commitmentYear : null,
    committed: monetary(row.valor_empenhado ?? ""), liquidated: monetary(row.valor_liquidado ?? ""), paid: monetary(row.valor_pago ?? ""),
  };
}
