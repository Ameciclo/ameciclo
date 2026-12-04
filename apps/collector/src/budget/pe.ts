import { decimal } from "./recife";

const columns = ["numero_empenho", "unidade_gestora", "credor", "cd_nm_funcao", "cd_nm_subfuncao", "cd_nm_prog", "cd_nm_acao", "cd_nm_subacao", "cd_ds_fonte_recurso", "vlrempenhado", "vlrliquidado", "vlrtotalpago"];

export function validatePeColumns(headers: string[]) {
  const missing = columns.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`Colunas ausentes na execução de PE: ${missing.join(", ")}`);
}

export function normalizePeRow(row: Record<string, string>) {
  // Historical files contain rows without a commitment number; the absence is
  // recorded, never guessed, and does not discard the whole year.
  const number = row.numero_empenho?.trim() || null;
  const match = number ? /^(\d{4})NE/i.exec(number) : null;
  // Prefix is a hint, not proof of accounting treatment or reference date.
  const commitmentYearHint = match ? Number(match[1]) : null;
  const splitCode = (name: string) => {
    const value = row[name]?.trim() ?? "";
    const parts = /^([^\s-]+)\s*-\s*(.*)$/.exec(value);
    return { code: parts?.[1] ?? null, title: parts?.[2]?.trim() || null };
  };
  return {
    commitmentNumber: number, commitmentYearHint,
    function: splitCode("cd_nm_funcao"), subfunction: splitCode("cd_nm_subfuncao"),
    program: splitCode("cd_nm_prog"), action: splitCode("cd_nm_acao"), subaction: splitCode("cd_nm_subacao"),
    funding: splitCode("cd_ds_fonte_recurso"),
    committed: decimal(row.vlrempenhado ?? ""), liquidated: decimal(row.vlrliquidado ?? ""), paid: decimal(row.vlrtotalpago ?? ""),
  };
}
