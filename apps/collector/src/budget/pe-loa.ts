import { decimal } from "./recife";

const columns = ["Exercício", "Órgão - Código", "UO - Código", "Função - Código", "Subfunção - Código", "Programa - Código", "Ação - Código", "Ação - Nome", "Subação - Código", "Fonte Recurso", "Natureza Despesa", "Valor Aprovado"];

export function validatePeLoaColumns(headers: string[]) {
  const missing = columns.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Colunas ausentes na LOA de PE: ${missing.join(", ")}`);
}

export function validatePeLoaRow(row: Record<string, string>, year: number) {
  if (row["Exercício"]?.trim() !== String(year)) throw new Error("Exercício divergente na LOA de PE");
  if (!row["Ação - Código"]?.trim() || !row["Órgão - Código"]?.trim()) throw new Error("Código de ação ou órgão ausente na LOA de PE");
  return decimal(row["Valor Aprovado"] ?? "");
}
