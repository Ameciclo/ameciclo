import type { ReactNode } from 'react';
import { singleDonut } from './utils/pieMarker';

// Marcadores da camada de Contagem no mapa: bolhas proporcionais ao total de ciclistas (padrão do preview aprovado).

export type CountSource = 'ameciclo' | 'prefeitura' | 'mixed';

// Métricas de "Colorir por" da Contagem (donut de percentual) e a propriedade que alimenta cada fonte.
export type CountMetric = {
  key: string;
  label: string;
  color: string;
  amecicloProp?: string;
  prefeituraProp?: string;
};

export const CONTAGEM_METRICS: CountMetric[] = [
  { key: 'total', label: 'Total', color: '#16a34a' },
  { key: 'women', label: 'Mulheres', color: '#8B5CF6', amecicloProp: 'mulheres' },
  { key: 'helmet', label: 'Capacete', color: '#10B981', amecicloProp: 'capacete' },
  { key: 'wrong_way', label: 'Contramão', color: '#EF4444', amecicloProp: 'contramao', prefeituraProp: 'wrong_way_percent' },
  { key: 'sidewalk', label: 'Calçada', color: '#F59E0B', amecicloProp: 'calcada' },
  { key: 'children', label: 'Crianças', color: '#3B82F6', amecicloProp: 'criancas' },
  { key: 'service', label: 'Serviço', color: '#6366F1', amecicloProp: 'servico' },
  { key: 'ride', label: 'Carona', color: '#EC4899', amecicloProp: 'carona' },
  { key: 'cargo', label: 'Carga', color: '#F97316', amecicloProp: 'cargueira', prefeituraProp: 'cargo_percent' },
];

// Diâmetro da bolha: cresce com a raiz do total (18px a 44px).
export function countMarkerSize(total: number): number {
  return Math.max(18, Math.min(44, Math.round(10 + Math.sqrt(Math.max(0, total)) * 0.65)));
}

export function countMarkerSourceLabel(source: CountSource): string {
  if (source === 'ameciclo') return 'Ameciclo';
  if (source === 'prefeitura') return 'Prefeitura';
  return 'Ameciclo + Prefeitura';
}

export function CountBubble({
  total,
  source,
  tooltip,
  size,
}: {
  total: number;
  source: CountSource;
  tooltip?: ReactNode;
  size?: number;
}) {
  const diameter = size ?? countMarkerSize(total);
  const fontSize = diameter >= 36 ? 12 : diameter >= 26 ? 10 : 9;
  const colorClasses =
    source === 'ameciclo'
      ? 'border-2 border-green-700 bg-green-500 text-white'
      : source === 'prefeitura'
        ? 'border-[2.5px] border-gray-900 bg-white text-gray-900'
        : 'border-[2.5px] border-green-700 text-gray-900';

  const style =
    source === 'mixed'
      ? { width: diameter, height: diameter, fontSize, background: 'linear-gradient(135deg, #22c55e 0 50%, #ffffff 50% 100%)' }
      : { width: diameter, height: diameter, fontSize };

  return (
    <div className="group relative" style={{ width: diameter, height: diameter }}>
      <div
        className={`flex h-full w-full items-center justify-center rounded-full font-bold tabular-nums opacity-80 shadow-md transition-all group-hover:scale-105 group-hover:opacity-100 ${colorClasses}`}
        style={style}
      >
        {total.toLocaleString('pt-BR')}
      </div>
      {tooltip && (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11px] font-normal leading-snug text-white shadow-xl group-hover:block">
          {tooltip}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-[5px] border-transparent border-t-gray-900" />
        </div>
      )}
    </div>
  );
}

export function CountClusterBubble({ count, source }: { count: number; source: CountSource }) {
  const diameter = Math.min(46, 32 + count * 1.5);
  const style =
    source === 'mixed'
      ? {
          width: diameter,
          height: diameter,
          background: 'linear-gradient(135deg, #22c55e 0 50%, #ffffff 50% 100%)',
          borderColor: '#15803d',
          textShadow: '0 0 2px #fff',
        }
      : source === 'prefeitura'
        ? { width: diameter, height: diameter }
        : { width: diameter, height: diameter };
  const colorClasses =
    source === 'prefeitura'
      ? 'border-2 border-gray-900 bg-white text-gray-900'
      : source === 'mixed'
        ? 'border-2 text-gray-900'
        : 'border-2 border-green-700 bg-green-500 text-white';
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-full font-bold opacity-85 shadow-md transition-all hover:scale-105 hover:opacity-100 ${colorClasses}`}
      style={style}
      title={`${count} pontos de contagem nesta área — clique para aproximar`}
    >
      <span className="text-xs leading-none">{count}</span>
      <span className="text-[8px] font-medium leading-tight opacity-90">pontos</span>
    </div>
  );
}

export function CountDonut({
  percentage,
  color,
  source,
  tooltip,
}: {
  percentage: number | null;
  color: string;
  source: CountSource;
  tooltip?: ReactNode;
}) {
  const size = 52;
  const borderColor = source === 'prefeitura' ? '#111827' : '#15803d';
  const svg =
    percentage === null
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="18" fill="#e5e7eb" /><text x="${size / 2}" y="${size / 2}" text-anchor="middle" dominant-baseline="central" font-size="14" font-family="sans-serif" fill="#9ca3af">?</text></svg>`
      : singleDonut(percentage, color, 18, size, 7, 9);

  return (
    <div className="group relative" style={{ width: size, height: size }}>
      <div
        className="flex items-center justify-center rounded-full border-2 bg-white/90 opacity-80 shadow-md transition-all group-hover:scale-105 group-hover:opacity-100 [&_svg]:block"
        style={{ width: size, height: size, borderColor }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {tooltip && (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11px] font-normal leading-snug text-white shadow-xl group-hover:block">
          {tooltip}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-[5px] border-transparent border-t-gray-900" />
        </div>
      )}
    </div>
  );
}
