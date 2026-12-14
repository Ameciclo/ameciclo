import { useEffect, useMemo, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import { PencilLine } from "lucide-react";
import { StatisticsBox } from "~/components/ExecucaoCicloviaria/StatisticsBox";
import { ExplanationBoxes } from "~/components/Dados/ExplanationBoxes";
import type { MemorialDados, Vitima } from "~/queries/dados.memorial";
import { MemorialCard } from "./MemorialCard";
import MemorialContribuir from "./MemorialContribuir";
import MemorialModal from "./MemorialModal";
import MemorialMap from "./MemorialMap";
import { MemorialTable } from "./MemorialTable";

type FiltroHomenagens = "todas" | "identificadas" | "bicicleta-branca";

interface MemorialClientSideProps {
  dados: MemorialDados;
}

// Atualiza a URL sem recarregar: o link `?vitima=C041` abre direto a história.
function sincronizarUrl(id: string | null) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (id) params.set("vitima", id);
  else params.delete("vitima");
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
  );
}

export default function MemorialClientSide({ dados }: MemorialClientSideProps) {
  const { vitimas, metadados } = dados;
  const search = useSearch({ strict: false }) as { vitima?: string };

  const [vitimaSelecionada, setVitimaSelecionada] = useState<Vitima | null>(
    () => vitimas.find((v) => v.id === search.vitima) ?? null,
  );
  const [filtro, setFiltro] = useState<FiltroHomenagens>("todas");
  const [contribuirAberto, setContribuirAberto] = useState(false);
  const [contribuirAlvo, setContribuirAlvo] = useState<Vitima | null>(null);

  // Sempre em datas decrescentes (mais recentes primeiro);
  // vítimas sem data identificada vão para o fim.
  const vitimasOrdenadas = useMemo(() => {
    const comData = vitimas.filter((v) => v.dataSort);
    const semData = vitimas.filter((v) => !v.dataSort);
    comData.sort((a, b) =>
      a.dataSort === b.dataSort
        ? a.id.localeCompare(b.id)
        : (b.dataSort ?? "").localeCompare(a.dataSort ?? "")
    );
    return [...comData, ...semData];
  }, [vitimas]);

  const estatisticas = useMemo(() => {
    const identificadas = vitimas.filter((v) => v.identificado).length;
    const comBicicleta = vitimas.filter((v) => v.bicicletaBranca).length;
    const municipios = new Set(vitimas.map((v) => v.municipio).filter(Boolean));
    return {
      total: vitimas.length,
      identificadas,
      comBicicleta,
      municipios: municipios.size,
    };
  }, [vitimas]);

  const homenagens = useMemo(() => {
    const base = vitimasOrdenadas;
    switch (filtro) {
      case "identificadas":
        return base.filter((v) => v.identificado);
      case "bicicleta-branca":
        return base.filter((v) => v.bicicletaBranca);
      default:
        return base;
    }
  }, [vitimasOrdenadas, filtro]);

  // Mantém o link compartilhável em sincronia com o detalhe aberto.
  useEffect(() => {
    sincronizarUrl(vitimaSelecionada?.id ?? null);
  }, [vitimaSelecionada]);

  // Voltar/avançar no navegador também abre e fecha o detalhe.
  useEffect(() => {
    const aoVoltar = () => {
      const id = new URLSearchParams(window.location.search).get("vitima");
      setVitimaSelecionada(vitimas.find((v) => v.id === id) ?? null);
    };
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, [vitimas]);

  const abrirContribuir = (alvo?: Vitima) => {
    setContribuirAlvo(alvo ?? null);
    setContribuirAberto(true);
  };

  return (
    <>
      <StatisticsBox
        subtitle="Cada ponto é uma pessoa — não um número"
        boxes={[
          { title: "Vítimas homenageadas", value: estatisticas.total },
          { title: "Identificadas", value: estatisticas.identificadas },
          { title: "Com bicicleta branca", value: estatisticas.comBicicleta },
          { title: "Municípios", value: estatisticas.municipios },
        ]}
      />

      <ExplanationBoxes
        boxes={[
          {
            title: "O que é este memorial?",
            description: metadados.descricao,
          },
          {
            title: "Sobre os dados",
            description: metadados.avisoDados,
          },
        ]}
      />

      {/* Mapa dos locais */}
      <section className="mx-auto container my-12">
        <h2 className="text-3xl font-bold text-center mb-4">Onde elas estavam</h2>
        <h3 className="text-xl text-center mb-8">
          Locais dos sinistros e das bicicletas brancas instaladas em memória
        </h3>
        <MemorialMap vitimas={vitimasOrdenadas} onSelect={setVitimaSelecionada} />
        <p className="text-center text-sm text-gray-500 mt-4 max-w-3xl mx-auto">
          {metadados.avisoLocalizacao}
        </p>
      </section>

      {/* Homenagens */}
      <section className="mx-auto container my-12">
        <h2 className="text-3xl font-bold text-center mb-2">Homenagens</h2>
        <h3 className="text-xl text-center mb-6">
          Pessoas ciclistas que perderam a vida no trânsito
        </h3>
        <div className="flex justify-center mb-6">
          <button
            type="button"
            onClick={() => abrirContribuir()}
            className="inline-flex items-center gap-2 rounded-full border border-ameciclo px-4 py-2 text-sm font-semibold text-ameciclo transition-colors hover:bg-ameciclo hover:text-white focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo focus-visible:ring-offset-2"
          >
            <PencilLine className="size-4" aria-hidden="true" />
            Contribua com uma história, foto ou correção
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-2 mb-6">
          {(
            [
              ["todas", `Todas (${vitimas.length})`],
              ["identificadas", `Identificadas (${estatisticas.identificadas})`],
              ["bicicleta-branca", `Com bicicleta branca (${estatisticas.comBicicleta})`],
            ] as [FiltroHomenagens, string][]
          ).map(([valor, label]) => (
            <button
              key={valor}
              onClick={() => setFiltro(valor)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                filtro === valor
                  ? "bg-ameciclo text-white border-ameciclo"
                  : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
              }`}
              aria-pressed={filtro === valor}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">
          {homenagens.length} homenagens exibidas.
        </p>
        <div className="flex flex-wrap -m-4">
          {homenagens.map((v) => (
            <MemorialCard key={v.id} vitima={v} onClick={setVitimaSelecionada} />
          ))}
        </div>
      </section>

      {/* Tabela completa */}
      <MemorialTable vitimas={vitimasOrdenadas} onSelect={setVitimaSelecionada} />

      <MemorialModal
        isOpen={vitimaSelecionada !== null}
        onClose={() => setVitimaSelecionada(null)}
        vitima={vitimaSelecionada}
        onContribuir={(v) => {
          setVitimaSelecionada(null);
          abrirContribuir(v);
        }}
      />

      <MemorialContribuir
        isOpen={contribuirAberto}
        onClose={() => setContribuirAberto(false)}
        vitimas={vitimasOrdenadas}
        alvo={contribuirAlvo}
      />
    </>
  );
}
