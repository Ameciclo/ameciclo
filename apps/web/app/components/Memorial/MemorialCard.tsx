import type { Vitima } from "~/queries/dados.memorial";
import { formatarData, nomeExibicao } from "./memorialUtils";

interface MemorialCardProps {
  vitima: Vitima;
  onClick: (vitima: Vitima) => void;
}

// Cartão de homenagem: foto quando existir, nome, data, local e um
// resumo da história. Segue o padrão visual dos cards de ameciclistas.
export function MemorialCard({ vitima, onClick }: MemorialCardProps) {
  return (
    <div className="w-full sm:w-1/2 md:w-1/3 xl:w-1/4 p-4">
      <button
        className="w-full text-left bg-white rounded-lg shadow-lg flex flex-col overflow-hidden cursor-pointer focus:ring-2 focus:ring-ameciclo focus:ring-offset-2 hover:shadow-xl transition-shadow"
        onClick={() => onClick(vitima)}
        aria-label={`Ver história de ${nomeExibicao(vitima)}`}
      >
        <div className="relative w-full aspect-square overflow-hidden bg-gray-200">
          {vitima.foto ? (
            <img
              src={vitima.foto}
              alt={`Homenagem a ${nomeExibicao(vitima)}`}
              className="absolute w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <img
              src="/icons/dados/memorial.svg"
              alt=""
              aria-hidden="true"
              className="absolute w-16 h-16 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40"
            />
          )}
          {vitima.bicicletaBranca && (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-white/95 text-gray-800 text-xs font-medium px-2 py-1 rounded-full shadow-sm">
              <img src="/icons/dados/memorial.svg" alt="" aria-hidden="true" className="w-3.5 h-3.5" />
              Bicicleta branca
            </span>
          )}
        </div>
        <div className="p-6 flex-1 flex flex-col">
          <h3 className="text-lg font-semibold text-gray-900 leading-tight">
            {nomeExibicao(vitima)}
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            {vitima.idade !== null && vitima.idade !== undefined
              ? `${vitima.idade} anos · `
              : ""}
            {formatarData(vitima)}
            {vitima.dataQualificador ? (
              <span className="italic text-gray-500"> ({vitima.dataQualificador})</span>
            ) : null}
          </p>
          <p className="text-sm text-gray-500 mt-1 line-clamp-2">{vitima.local}</p>
          {vitima.bio ? (
            <p className="text-sm text-gray-600 mt-3 line-clamp-3">{vitima.bio}</p>
          ) : null}
        </div>
      </button>
    </div>
  );
}
