import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";

import { withDb } from "../src";
import { cyclingCity, cyclingPdcProject, cyclingTypology } from "../src/schema";
import { RMR_CITIES, TYPOLOGIES } from "../src/cycling/transform";

// Semeia o mínimo do módulo de ciclovias para a sincronização com o OpenStreetMap
// funcionar sem o export do atlas (db:import-ciclo-infra, que depende de
// data/cycling/ — arquivos locais git-ignored): tipologias, os limites dos 14
// municípios da RMR a partir do GeoJSON público que o mapa da plataforma usa
// (apps/web/public/data/rmr-municipios.geojson) e um catálogo do PDC com um
// projeto sem relação vinculada, apenas para passar da checagem do sync. As vias
// em si vêm do OpenStreetMap pelo sync semanal (db:sync-ciclo-infra).
//
//   pnpm --filter @ameciclo/db db:seed-cycling-minimo

try {
  process.loadEnvFile();
} catch {}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set (packages/db/.env)");

const geojson = JSON.parse(readFileSync(new URL("../../../apps/web/public/data/rmr-municipios.geojson", import.meta.url), "utf8")) as {
  features: { properties: { id: string; name: string }; geometry: { type: string; coordinates: unknown } }[];
};

const cities = geojson.features
  .map((f) => ({ ibge: Number(f.properties.id), name: f.properties.name, geometry: f.geometry }))
  .filter((c) => RMR_CITIES.includes(c.ibge));

await withDb(connectionString, async (db) => {
  await db.transaction(async (tx) => {
    for (const t of TYPOLOGIES) {
      await tx.insert(cyclingTypology).values({ key: t.key, label: t.label, color: t.color, sortOrder: t.sortOrder }).onConflictDoNothing();
    }
    for (const city of cities) {
      const multi = city.geometry.type === "Polygon" ? { type: "MultiPolygon", coordinates: [city.geometry.coordinates] } : city.geometry;
      await tx
        .insert(cyclingCity)
        .values({
          ibgeCode: city.ibge,
          name: city.name,
          isRmr: true,
          boundary: sql`ST_SetSRID(ST_Multi(ST_GeomFromGeoJSON(${JSON.stringify(multi)})), 4326)`,
        })
        .onConflictDoNothing();
    }
    await tx
      .insert(cyclingPdcProject)
      .values({
        ref: "PDC-SEED",
        name: "Catálogo mínimo (sincronização OSM)",
        typologyKey: "ciclovia",
        stage: "existing",
        notes: "Projeto placeholder para viabilizar o db:sync-ciclo-infra sem o export do atlas. Sem relação OSM vinculada: as vias vêm do Overpass.",
      })
      .onConflictDoNothing();
  });
  const [{ n }] = (await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM cycling_city`)).rows;
  console.log(`${n} municípios da RMR semeados; tipologias e catálogo mínimo prontos.`);
});
