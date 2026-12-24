import { useState } from 'react';
import { CheckCircle, XCircle, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';

// Rodapé de status dos dados da sidebar: resumo discreto (online/offline), lista de fontes e recarregar.

export type DataError = { type: string; message: string };

const API_SERVICES = [
  { key: 'bicicletarios', name: 'Bicicletários' },
  { key: 'bikepe', name: 'Estações Bike PE' },
  { key: 'infraestrutura', name: 'Infraestrutura Cicloviária' },
  { key: 'pontos-contagem', name: 'Pontos de Contagem' },
  { key: 'execucao-cicloviaria', name: 'Plano Diretor Cicloviário' },
  { key: 'perfil', name: 'Perfil de Ciclistas' },
  { key: 'sinistros', name: 'Sinistros com vítima' },
];

export function DataStatusFooter({ errors, onReload }: { errors: DataError[]; onReload?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  const errorTypes = errors.map((e) => e.type);
  const hasErrors = errors.length > 0;

  const handleReload = async () => {
    if (!onReload || isReloading) return;
    setIsReloading(true);
    try {
      await onReload();
    } finally {
      setTimeout(() => setIsReloading(false), 1000);
    }
  };

  return (
    <div
      className={`shrink-0 border-t px-2 py-1.5 text-xs ${hasErrors ? 'bg-red-50/70' : 'bg-white'}`}
      data-testid="data-status-footer"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm p-1.5 text-left hover:bg-gray-100"
        >
          {hasErrors ? (
            <XCircle className="size-4 shrink-0 text-red-500" aria-hidden="true" />
          ) : (
            <CheckCircle className="size-4 shrink-0 text-green-500" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-gray-800">Status dos dados</span>
          <span
            className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
              hasErrors ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
            }`}
          >
            {hasErrors ? `${errors.length} offline` : 'Online'}
          </span>
          {expanded ? (
            <ChevronUp className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
          )}
        </button>
        {onReload && (
          <button
            type="button"
            onClick={handleReload}
            disabled={isReloading}
            title="Recarregar dados"
            aria-label="Recarregar dados"
            className="rounded-sm p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 disabled:text-gray-400"
          >
            <RefreshCw className={`size-3.5 ${isReloading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-1 space-y-1.5 border-t border-gray-200 pt-2">
          {API_SERVICES.map((service) => {
            const offline = errorTypes.includes(service.key);
            return (
              <div key={service.key} className="flex items-center justify-between gap-2 px-1">
                <span className="truncate text-gray-600">{service.name}</span>
                <span
                  className={`flex shrink-0 items-center gap-1 ${
                    offline ? 'text-red-600' : 'text-green-600'
                  }`}
                >
                  {offline ? <XCircle className="size-3" aria-hidden="true" /> : <CheckCircle className="size-3" aria-hidden="true" />}
                  {offline ? 'Offline' : 'Online'}
                </span>
              </div>
            );
          })}
          {hasErrors && (
            <p className="px-1 pt-1 text-[11px] text-gray-500">
              Alguns dados podem não aparecer no mapa devido a problemas de conectividade.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
