// Values are kept as decimal strings, never JS floating point. Empty is unknown, not zero.
export function decimal(value: string): string | null {
  const input = value.trim();
  if (!input) return null;
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(input)) throw new Error(`Valor monetário inválido: ${input}`);
  const negative = input.startsWith("-");
  const [whole, fraction = ""] = (negative ? input.slice(1) : input).split(".");
  return `${negative ? "-" : ""}${whole}.${fraction.padEnd(2, "0")}`;
}

const columns = ["Ano", "Mês", "Código da Função", "Código de Sub-função", "Código de Programa", "Código da Ação", "Ação", "Código da Fonte", "Dotação Inicial", "Dotação Atualizada", "Empenhado", "Liquidado", "Pago"] as const;

export function validateRecifeColumns(headers: string[]) {
  const missing = columns.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`Colunas ausentes no arquivo Recife: ${missing.join(", ")}`);
}

export function normalizeRecifeRow(row: Record<string, string>, expectedYear: number) {
  const year = Number(row.Ano?.trim());
  const month = Number(row["Mês"]?.trim());
  if (year !== expectedYear || !Number.isInteger(month) || month < 0 || month > 12) throw new Error("Ano ou mês inválido");
  // 2024 uses "Mês" 0 as an all-zero placeholder line; it is stored as absent,
  // never as a fake month, and the raw value stays in the original JSON.
  const normalizedMonth = month === 0 ? null : month;
  const code = (name: string) => {
    const value = row[name]?.trim();
    if (!value) throw new Error(`Código obrigatório ausente: ${name}`);
    return value;
  };
  return {
    year, month: normalizedMonth,
    functionCode: code("Código da Função"), subfunctionCode: code("Código de Sub-função"),
    programCode: code("Código de Programa"), actionCode: code("Código da Ação"),
    actionTitle: code("Ação"), sourceCode: code("Código da Fonte"),
    initial: decimal(row["Dotação Inicial"] ?? ""), updated: decimal(row["Dotação Atualizada"] ?? ""),
    committed: decimal(row.Empenhado ?? ""), liquidated: decimal(row.Liquidado ?? ""), paid: decimal(row.Pago ?? ""),
  };
}
