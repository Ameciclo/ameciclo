"use client";

// Infraestrutura cicloviária (PRD §2.7, §6.7): reutiliza a malha que a plataforma
// sincroniza do OSM (cycling_way), classificada exclusivamente pelas tags —
// ciclovias, ciclofaixas e estruturas não segregadas. `separate` não duplica
// ciclovia no eixo da rua e `segregated=yes` sozinho não prova proteção física.

import { useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import { CYCLING_CLASS_LABELS } from "@ameciclo/db/parking-dictionary";
import { redeQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import type { MunicipalityMeta } from "./EstacionamentoObservatorio";
import { Indisponivel, Section, km, meters, n, n1, pct1 } from "./shared";
import { StatCard } from "../Observatorio/StatCard";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
}

const REDE_OPTIONS = [
  { value: "combinada", label: "Rede combinada" },
  { value: "ciclovia", label: "Ciclovias" },
  { value: "ciclofaixa", label: "Ciclofaixas" },
  { value: "outras", label: "Outras (não segregadas)" },
  { value: "protecao", label: "Com separação física explícita" },
] as const;

const CYCLING_COLORS: Record<string, string> = {
  ciclovia: "#059669",
  ciclofaixa: "#2563eb",
  outras: "#d97706",
};

export function Rede({ search, municipality }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  const recorte = search.rede ?? "combinada";

  const { data, error } = useSuspenseQuery(
    redeQueryOptions({ municipalityId: municipality?.id ?? 1, neighborhoodId: search.bairro ?? null, scenario: search.cen ?? "qualquer", rede: recorte }),
  );

  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), resetScroll: false });

  if (error || data.totalKm === 0) {
    return (
      <Indisponivel
        title="Rede cicloviária indisponível para o recorte"
        text="A malha cicloviária vem da sincronização semanal da plataforma com o OpenStreetMap (tabela cycling_way). Nenhum trecho classificado atende ao recorte pedido — verifique o filtro ou aguarde a próxima sincronização."
      />
    );
  }

  const classes = data.kmByClass.map((c) => ({ ...c, label: CYCLING_CLASS_LABELS[c.classe as keyof typeof CYCLING_CLASS_LABELS] ?? c.classe, color: CYCLING_COLORS[c.classe] }));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Recorte:
          <select value={recorte} onChange={(event) => update({ rede: event.target.value as "combinada" | "ciclovia" | "ciclofaixa" | "outras" | "protecao" })} className="rounded-md border border-gray-200 bg-white px-2 py-1">
            {REDE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <span className="text-sm text-gray-600">
          Cenário de oferta: <strong>{search.cen === "livre" ? "livre acesso explícito" : "qualquer estacionamento mapeado"}</strong> — mude na seção de destinos.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Extensão no recorte" value={km(data.totalKm)} note={`Dentro do município; trechos contados uma vez (${classes.map((c) => `${c.label}: ${n1(c.km)} km`).join(", ")})`} />
        <StatCard
          label="Distância mediana da oferta à rede"
          value={meters(data.parking.medianM)}
          note={`Média ${meters(data.parking.averageM)}; ${n(data.parking.censored)} censurados na fronteira da extração`}
        />
        <StatCard
          label="Oferta a até 50 m da rede"
          value={pct1(data.parking.withinR.find((r) => r.radiusM === 50)?.locationsPct)}
          note={`${n(data.parking.withinR.find((r) => r.radiusM === 50)?.locations)} de ${n(data.parking.locations)} locais elegíveis`}
        />
        <StatCard
          label="Rede próxima de estacionamentos"
          value={km(data.networkInBuffersKm)}
          note={`Extensão da rede dentro de ${meters(50)} de um local elegível, sobre ${km(data.totalKm)} no recorte`}
        />
      </div>

      <Section
        title="Proximidade por raio"
        description="Parcela da oferta elegível (locais e vagas conhecidas) dentro de cada raio da rede no recorte. Vagas sem capacidade informada não são imputadas."
      >
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3">Raio</th>
                <th className="px-4 py-3 text-right">Locais próximos</th>
                <th className="px-4 py-3 text-right">% dos locais</th>
                <th className="px-4 py-3 text-right">Vagas conhecidas próximas</th>
                <th className="px-4 py-3 text-right">% das vagas conhecidas</th>
              </tr>
            </thead>
            <tbody>
              {data.parking.withinR.map((row) => (
                <tr key={row.radiusM} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2.5 text-gray-900">{meters(row.radiusM)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{n(row.locations)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{pct1(row.locationsPct)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{row.spaces === null ? "—" : n(row.spaces)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{pct1(row.spacesPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          A razão “locais por km de rede” é municipal (total do território sobre a extensão da rede), não uma medida de proximidade. Extensão com separação física explicitamente
          mapeada: {km(data.protectedKm)} — `segregated=yes` sozinho não conta como proteção contra tráfego motorizado.
        </p>
      </Section>

      <Section title="Como a rede é classificada" description="Descritivo, a partir das tags do OSM — não é avaliação de segurança.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {classes.map((c) => (
            <div key={c.classe} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                <h3 className="font-medium text-gray-900">{c.label}</h3>
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ameciclo">{n1(c.km)} km</p>
              <p className="mt-1 text-xs text-gray-500">
                {c.classe === "ciclovia"
                  ? "highway=cycleway ou cycleway=track (inclusive opposite_track e lados). Um caminho dedicado no mapeamento não prova proteção física em cada trecho."
                  : c.classe === "ciclofaixa"
                    ? "cycleway=lane (inclusive opposite_lane e lados). Sinalização de faixa; proteção física só quando a tag de separação existe."
                    : "shared_lane, share_busway e compartilhados com pedestres: não são ciclovias nem ciclofaixas segregadas."}
              </p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
