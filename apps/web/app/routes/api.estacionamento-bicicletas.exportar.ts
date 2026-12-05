import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { CAPACITY_BUCKETS, METHODOLOGY_VERSION, OSM_ATTRIBUTION, OSM_COPYRIGHT_URL } from "@ameciclo/db/parking-dictionary";

// Exportação do inventário (PRD §9): CSV em UTF-8 com cabeçalhos estáveis e
// GeoJSON conforme RFC 7946 com o bloco `meta` (fonte, data, metodologia).
// Os mesmos filtros da tela; células que começam com = + - @ são protegidas contra
// injeção de fórmulas, e capacidade zero sai como 0, ausente sai vazio.

const SearchSchema = z.object({
  formato: z.enum(["csv", "geojson"]).default("csv"),
  mun: z.coerce.number().int().positive().default(1),
  bairro: z.coerce.number().int().positive().optional(),
  tipo: z.string().optional(),
  acesso: z.string().optional(),
  capacidade: z.string().optional(),
  cobertura: z.string().optional(),
  gratuito: z.string().optional(),
});

const CSV_COLUMNS = [
  "osm_type",
  "osm_id",
  "nome",
  "bairro",
  "tipo",
  "capacidade",
  "capacidade_como_veio_do_osm",
  "acesso",
  "classe_de_acesso",
  "coberto",
  "interior",
  "gratuito",
  "iluminado",
  "vigilancia",
  "operador",
  "horario",
  "permanencia_maxima",
  "bicicletas_de_carga",
  "capacidade_de_carga",
  "como_esta_mapeado",
  "versao_osm",
  "data_da_edicao_osm",
  "latitude",
  "longitude",
  "link_osm",
] as const;

/** CSV seguro contra fórmulas injetadas por textos de origem (PRD §9). */
const csvCell = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
};

export const Route = createFileRoute("/api/estacionamento-bicicletas/exportar")({
  validateSearch: SearchSchema,
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const input = SearchSchema.parse(Object.fromEntries(url.searchParams.entries()));
        const { withDb } = await import("~/lib/db.server");
        const { getParkingMunicipalities, getParkingExportRows, getParkingExportGeojson } = await import("@ameciclo/db/parking-read");

        const meta = await withDb((db) => getParkingMunicipalities(db));
        const municipality = meta.find((m) => m.id === input.mun) ?? meta[0];
        const sourceAsOf = municipality?.sourceAsOf ?? null;
        const query = {
          municipalityId: input.mun,
          neighborhoodId: input.bairro ?? null,
          parkingTypes: split(input.tipo),
          accessClasses: split(input.acesso)?.filter((a) => a !== "__nao_informado" || true),
          capacityBuckets: split(input.capacidade)?.filter((c) => CAPACITY_BUCKETS.some((b) => b.key === c)),
          covered: split(input.cobertura),
          fee: split(input.gratuito),
        };

        if (input.formato === "geojson") {
          const collection = await withDb((db) =>
            getParkingExportGeojson(db, query, {
              fonte: "OpenStreetMap",
              licenca: "ODbL",
              atribuicao: OSM_ATTRIBUTION,
              atribuicaoUrl: OSM_COPYRIGHT_URL,
              municipio: municipality?.name ?? null,
              dataDoSnapshotOsm: sourceAsOf,
              versaoMetodologica: METHODOLOGY_VERSION,
              filtros: `${input.mun}${input.bairro ? ` bairro=${input.bairro}` : ""}${input.tipo ? ` tipo=${input.tipo}` : ""}${input.acesso ? ` acesso=${input.acesso}` : ""}${input.capacidade ? ` capacidade=${input.capacidade}` : ""}${input.cobertura ? ` cobertura=${input.cobertura}` : ""}${input.gratuito ? ` gratuito=${input.gratuito}` : ""}`,
              geometria: "original em EPSG:4326, conforme RFC 7946",
            }),
          );
          return new Response(JSON.stringify(collection), {
            headers: {
              "Content-Type": "application/geo+json; charset=utf-8",
              "Content-Disposition": `attachment; filename="estacionamento-de-bicicletas-${municipality?.name.toLowerCase() ?? "export"}.geojson"`,
              "Cache-Control": "public, max-age=300, s-maxage=3600",
            },
          });
        }

        const rows = await withDb((db) => getParkingExportRows(db, query));
        const lines = [CSV_COLUMNS.join(",")];
        for (const row of rows) {
          lines.push(
            [
              row.osm_type,
              row.osm_id,
              csvCell(row.name),
              csvCell(row.neighborhood),
              csvCell(row.parking_type),
              row.capacity === null ? "" : row.capacity,
              csvCell(row.capacity_raw),
              csvCell(row.access),
              row.access_class,
              csvCell(row.covered),
              csvCell(row.indoor),
              csvCell(row.fee),
              csvCell(row.lit),
              csvCell(row.surveillance),
              csvCell(row.operator),
              csvCell(row.opening_hours),
              csvCell(row.maxstay),
              csvCell(row.cargo_bike),
              row.cargo_capacity === null ? "" : row.cargo_capacity,
              row.geom_kind,
              row.osm_version === null ? "" : row.osm_version,
              csvCell(row.osm_timestamp),
              row.latitude === null ? "" : row.latitude.toFixed(6),
              row.longitude === null ? "" : row.longitude.toFixed(6),
              `https://www.openstreetmap.org/${row.osm_type}/${row.osm_id}`,
            ].join(","),
          );
        }
        // O BOM faz o Excel reconhecer o UTF-8 (padrão da rota de contagens).
        const csv = `\uFEFF${lines.join("\n")}`;
        return new Response(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="estacionamento-de-bicicletas-${municipality?.name.toLowerCase() ?? "export"}.csv"`,
            "Cache-Control": "public, max-age=300, s-maxage=3600",
            // Metadados de reutilização via HEADERS, além do README do módulo.
            "X-Data-Source": "OpenStreetMap (ODbL)",
            "X-Data-As-Of": sourceAsOf ?? "",
            "X-Methodology-Version": METHODOLOGY_VERSION,
          },
        });
      },
    },
  },
});

const split = (value: string | undefined) => value?.split(",").map((v) => v.trim()).filter(Boolean);
