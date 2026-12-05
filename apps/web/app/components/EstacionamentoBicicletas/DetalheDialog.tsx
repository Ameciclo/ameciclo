"use client";

// O painel de detalhe de um local (PRD §2.4): atributos como o OSM os informa —
// o desconhecido aparece como desconhecido, nunca como zero — com a distância ao
// vizinho mais próximo, as alternativas no raio e o link para ver/editar no OSM.

import { useQuery } from "@tanstack/react-query";
import { PARKING_TYPE_LABELS } from "@ameciclo/db/parking-dictionary";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ameciclo/ui/components/dialog";

import { detalheQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import { AccessBadge } from "./EstacionamentoObservatorio";
import { Indisponivel, accessClassLabel, capacityLabel, meters, n, osmUrl } from "./shared";

interface Props {
  detalhe: { osmType: "node" | "way" | "relation"; osmId: number } | null;
  municipalityId: number;
  scenario: "qualquer" | "livre";
  onClose: () => void;
}

export function DetalheDialog({ detalhe, municipalityId, scenario, onClose }: Props) {
  const { data, error, isPending } = useQuery({
    ...detalheQueryOptions({ municipalityId, scenario, osmType: detalhe?.osmType ?? "node", osmId: detalhe?.osmId ?? 1 }),
    enabled: detalhe !== null,
  });

  const close = () => {
    onClose();
  };

  return (
    <Dialog open={detalhe !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {detalhe === null ? null : error ? (
          <DialogHeader>
            <DialogTitle>Estacionamento de bicicletas</DialogTitle>
            <DialogDescription>
              <Indisponivel title="Não foi possível carregar os detalhes." text="Tente abrir novamente em instantes." />
            </DialogDescription>
          </DialogHeader>
        ) : isPending || !data ? (
          <div aria-busy className="space-y-3">
            <div className="h-6 w-2/3 animate-pulse rounded bg-gray-100" />
            <div className="h-24 animate-pulse rounded bg-gray-100" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{data.name ?? "Estacionamento de bicicletas"}</DialogTitle>
              <DialogDescription asChild>
                <div className="space-y-4">
                  <p className="text-sm">
                    {data.neighborhood ? `Bairro: ${data.neighborhood}` : "Sem bairro identificado no OSM"}
                    {data.neighborhoodConflict && " (sobreposição de bairros: atribuição por menor área)"}
                    {!data.inMunicipality && " — fora do município (candidato da faixa externa)"}
                  </p>

                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <DetailRow label="Tipo" value={data.parkingType ? PARKING_TYPE_LABELS[data.parkingType] ?? data.parkingType : "Não informado"} />
                    <DetailRow label="Capacidade" value={capacityLabel(data.capacity)} />
                    {data.capacity === null && data.capacityRaw && <DetailRow label="Capacidade (como veio do OSM)" value={data.capacityRaw} />}
                    <DetailRow label="Acesso" value={accessClassLabel(data.accessClass)} extra={<AccessBadge value={data.accessClass} />} />
                    {data.access && <DetailRow label="Acesso (tag original)" value={data.access} />}
                    <DetailRow label="Cobertura" value={data.covered === "yes" ? "Coberto" : data.covered === "no" ? "A céu aberto" : "Não informado"} />
                    {data.indoor && <DetailRow label="Interior" value={data.indoor} />}
                    <DetailRow label="Gratuidade" value={data.fee === "no" ? "Gratuito" : data.fee === "yes" ? "Pago" : "Não informado"} />
                    <DetailRow label="Iluminação" value={data.lit === "yes" ? "Iluminado" : data.lit === "no" ? "Sem iluminação informada" : "Não informado"} />
                    <DetailRow label="Vigilância" value={data.surveillance ?? "Não informado"} />
                    {data.operator && <DetailRow label="Operador" value={data.operator} />}
                    {data.openingHours && <DetailRow label="Horário" value={data.openingHours} />}
                    {data.maxstay && <DetailRow label="Permanência máxima" value={data.maxstay} />}
                    {data.cargoBike && <DetailRow label="Bicicletas de carga" value={`${data.cargoBike === "yes" ? "Suporta" : data.cargoBike} ${data.cargoCapacity !== null ? `(${n(data.cargoCapacity)} vagas específicas)` : ""}`.trim()} />}
                    <DetailRow label="Como está mapeado" value={data.geomKind === "point" ? "Ponto" : data.geomKind === "line" ? "Linha" : "Área"} />
                    <DetailRow label="Última edição no OSM" value={data.osmTimestamp ? `${new Date(data.osmTimestamp).toLocaleDateString("pt-BR", { timeZone: "UTC" })} (versão ${data.osmVersion ?? "?"})` : "Não informada"} />
                  </dl>

                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
                    <p className="font-medium text-gray-800">Vizinhos</p>
                    <p className="mt-1 text-gray-700">
                      {data.nearest
                        ? `Mais próximo: ${meters(data.nearest.distanceM)}${data.nearest.name ? ` — ${data.nearest.name}` : ""}.`
                        : "Sem vizinho comprovável na área de extração."}
                    </p>
                    <ul className="mt-1 text-gray-700">
                      {data.alternatives.map((alt) => (
                        <li key={alt.radiusM}>
                          Alternativas em {meters(alt.radiusM)}: {n(alt.locations)} {alt.locations === 1 ? "local" : "locais"}
                          {alt.spaces !== null ? ` (${capacityLabel(alt.spaces)})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a href={osmUrl(data.osmType, data.osmId)} target="_blank" rel="noreferrer" className="inline-block text-sm text-ameciclo underline underline-offset-2">
                    Ver/editar no OpenStreetMap
                  </a>
                </div>
              </DialogDescription>
            </DialogHeader>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <>
      <dt className="text-gray-500">{label}</dt>
      <dd className="flex items-center gap-2 text-gray-900">
        {value}
        {extra}
      </dd>
    </>
  );
}
