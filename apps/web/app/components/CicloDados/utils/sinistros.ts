// Severidade das vias na camada de Sinistros com vítima, pelo total de chamados do SAMU no período.
// Faixas e cores iguais às do painel: Alta ≥150 (vermelho), Média 50–149 (laranja), Baixa <50 (amarelo).

export type SinistroSeverity = 'high' | 'medium' | 'low';

export function sinistroSeverity(calls: number): SinistroSeverity {
  if (calls >= 150) return 'high';
  if (calls >= 50) return 'medium';
  return 'low';
}

export const SINISTRO_STYLE: Record<SinistroSeverity, { color: string; width: number; opacity: number }> = {
  high: { color: '#DC2626', width: 6, opacity: 0.9 },
  medium: { color: '#F59E0B', width: 5, opacity: 0.8 },
  low: { color: '#FBBF24', width: 4, opacity: 0.7 },
};

export const SINISTRO_LABEL: Record<SinistroSeverity, string> = {
  high: 'Alta periculosidade',
  medium: 'Média periculosidade',
  low: 'Baixa periculosidade',
};
