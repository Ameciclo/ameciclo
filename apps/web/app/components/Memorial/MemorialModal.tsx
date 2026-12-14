import { useEffect, useState } from "react";
import { PencilLine, Share2 } from "lucide-react";
import { useFocusTrap } from "~/hooks/useFocusTrap";
import type { Vitima } from "~/queries/dados.memorial";
import {
  formatarData,
  idadeExibicao,
  nomeExibicao,
  SITUACAO_BICICLETA_LABEL,
} from "./memorialUtils";

type MemorialModalProps = {
  isOpen: boolean;
  onClose: () => void;
  vitima: Vitima | null;
  onContribuir?: (vitima: Vitima) => void;
};

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-widest text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-800">{children}</dd>
    </div>
  );
}

// Detalhes completos de uma vítima: história, local, data e situação
// da bicicleta branca, quando houver.
export default function MemorialModal({
  isOpen,
  onClose,
  vitima,
  onContribuir,
}: MemorialModalProps) {
  const modalRef = useFocusTrap(isOpen);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setCopiado(false);
  }, [vitima?.id, isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [isOpen, onClose]);

  if (!isOpen || !vitima) return null;

  const gb = vitima.bicicletaBranca;

  // Link permanente desta história. Compartilha pelo menu do sistema quando
  // existir; caso contrário, copia para a área de transferência.
  const compartilhar = async () => {
    const url = `${window.location.origin}${window.location.pathname}?vitima=${vitima.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: nomeExibicao(vitima),
          text: `Memória de ${nomeExibicao(vitima)} — Memorial de Ciclistas Vítimas de Trânsito`,
          url,
        });
        return;
      } catch {
        // Compartilhamento cancelado: cai para a cópia do link.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
    } catch {
      window.prompt("Copie o link desta história:", url);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-labelledby="memorial-modal-title"
      aria-modal="true"
    >
      <div
        ref={modalRef}
        className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 relative outline-hidden"
        onClick={(e) => e.stopPropagation()}
        tabIndex={-1}
      >
        <button
          className="absolute top-3 right-3 text-gray-600 hover:text-gray-900 text-2xl font-bold focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo focus-visible:ring-offset-2"
          onClick={onClose}
          aria-label="Fechar detalhes"
        >
          &times;
        </button>

        <div className="flex flex-col items-center text-center">
          {vitima.foto ? (
            <img
              src={vitima.foto}
              alt={`Homenagem a ${nomeExibicao(vitima)}`}
              className="w-48 h-48 object-cover rounded-lg mb-4"
            />
          ) : (
            <img
              src="/icons/dados/memorial.svg"
              alt=""
              aria-hidden="true"
              className="w-20 h-20 mb-4 opacity-40"
            />
          )}
          <h2 className="text-2xl font-bold text-gray-900" id="memorial-modal-title">
            {nomeExibicao(vitima)}
          </h2>
          {vitima.apelido ? (
            <p className="text-gray-600 italic">conhecido(a) como {vitima.apelido}</p>
          ) : null}
          {vitima.nomeAlternativo ? (
            <p className="text-sm text-gray-500 mt-1">
              Nome divergente nas fontes: {vitima.nomeAlternativo}
            </p>
          ) : null}

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 w-full text-left">
            <Meta label="Idade">{idadeExibicao(vitima)}</Meta>
            <Meta label="Data">
              {formatarData(vitima)}
              {vitima.dataQualificador ? (
                <span className="italic text-gray-500"> ({vitima.dataQualificador})</span>
              ) : null}
            </Meta>
            <Meta label="Local">{vitima.local}</Meta>
            <Meta label="Município">{vitima.municipio ?? "não identificado"}</Meta>
            {vitima.modo ? <Meta label="Modo">{vitima.modo}</Meta> : null}
            <Meta label="Confiabilidade do registro">
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                  vitima.confianca === "alta"
                    ? "bg-green-100 text-green-800"
                    : vitima.confianca === "média"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-gray-100 text-gray-700"
                }`}
              >
                {vitima.confianca}
              </span>
            </Meta>
          </dl>

          {vitima.bio ? (
            <p className="text-gray-700 text-sm leading-relaxed mt-6 text-left">
              {vitima.bio}
            </p>
          ) : null}
          {vitima.nota ? (
            <p className="text-gray-500 text-sm leading-relaxed mt-4 text-left border-l-4 border-gray-200 pl-4 italic">
              {vitima.nota}
            </p>
          ) : null}

          {vitima.fotos.length > 0 ? (
            <div className="w-full mt-6 text-left">
              <h3 className="text-sm font-semibold text-gray-800 uppercase tracking-widest mb-2">
                Homenagens
              </h3>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {vitima.fotos.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Foto de homenagem a ${nomeExibicao(vitima)} (${i + 1})`}
                    className="h-28 rounded-lg object-cover shadow-sm"
                    loading="lazy"
                  />
                ))}
              </div>
            </div>
          ) : null}

          {gb ? (
            <div className="w-full mt-6 bg-gray-50 rounded-lg p-4 text-left">
              <h3 className="text-sm font-semibold text-gray-800 uppercase tracking-widest mb-2 flex items-center gap-2">
                <img src="/icons/dados/memorial.svg" alt="" aria-hidden="true" className="w-4 h-4" />
                Bicicleta branca
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Meta label="Situação">
                  {SITUACAO_BICICLETA_LABEL[gb.situacaoTipo] ?? gb.situacao}
                </Meta>
                {gb.quando ? <Meta label="Quando">{gb.quando}</Meta> : null}
                {gb.local ? <Meta label="Local da instalação">{gb.local}</Meta> : null}
                {gb.responsaveis ? <Meta label="Responsáveis">{gb.responsaveis}</Meta> : null}
              </dl>
              <p className="text-xs text-gray-500 mt-2">{gb.situacao}</p>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void compartilhar()}
              className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo focus-visible:ring-offset-2"
            >
              <Share2 className="size-4" aria-hidden="true" />
              {copiado ? "Link copiado" : "Compartilhar"}
            </button>
            {onContribuir ? (
              <button
                type="button"
                onClick={() => onContribuir(vitima)}
                className="inline-flex items-center gap-2 rounded-full bg-ameciclo px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo focus-visible:ring-offset-2"
              >
                <PencilLine className="size-4" aria-hidden="true" />
                Contribuir com informação
              </button>
            ) : null}
          </div>

          {vitima.fontes.length > 0 ? (
            <p className="text-xs text-gray-400 mt-6 text-left">
              Fontes (publicações do acervo): {vitima.fontes.join(" · ")}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
