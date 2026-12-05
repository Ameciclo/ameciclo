import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Camadas pesadas do mapa do observatório, cacheadas na borda (PRD §10: limitar
// payload, agregação sempre no servidor). As camadas leves (pontos, bairros,
// cobertura, destinos, hexágonos) vão por server function junto com a página;
// aqui ficam a malha de ruas coberta/descoberta e a rede cicloviária, que mudam
// uma vez por importação.

const SearchSchema = z.object({
  camada: z.enum(["ruas", "rede"]),
  mun: z.coerce.number().int().positive().default(1),
  raio: z.coerce.number().int().min(25).max(1000).default(100),
  cen: z.enum(["qualquer", "livre"]).default("qualquer"),
});

export const Route = createFileRoute("/api/estacionamento-bicicletas/mapa")({
  validateSearch: SearchSchema,
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const { camada, mun, raio, cen } = SearchSchema.parse(Object.fromEntries(url.searchParams.entries()));
        const { withDb } = await import("~/lib/db.server");

        if (camada === "rede") {
          const { getCyclingGeojson } = await import("@ameciclo/db/parking-read");
          const collection = await withDb((db) => getCyclingGeojson(db, mun));
          return new Response(JSON.stringify(collection), {
            headers: { "Content-Type": "application/geo+json; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=3600" },
          });
        }

        const { getStreetsCoverageGeojson } = await import("@ameciclo/db/parking-read");
        // Filtros de atributo não entram nesta rota: a malha é o denominador fixo
        // da cobertura (PRD §6.5); só o cenário de oferta e o raio mudam a mancha.
        const collection = await withDb((db) => getStreetsCoverageGeojson(db, { municipalityId: mun, scenario: cen }, raio));
        return new Response(JSON.stringify(collection), {
          headers: { "Content-Type": "application/geo+json; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=3600" },
        });
      },
    },
  },
});
