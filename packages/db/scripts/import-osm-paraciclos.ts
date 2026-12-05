import { fetchParkingSnapshot } from "../src/parking/snapshot";
import { MIN_DESTINATIONS, MIN_NEIGHBORHOODS, MIN_PARKING, MIN_STREETS, syncParking } from "../src/parking/sync";
import { withDb } from "../src";

// Importa do OpenStreetMap o retrato completo do Observatório de Paraciclos e
// Bicicletários para o município piloto (Recife): limite, bairros, estacionamentos
// com geometria original, destinos urbanos, entradas e malha de ruas, com uma
// faixa externa de 1 km ao redor do município.
//
//   pnpm --filter @ameciclo/db db:import-osm-paraciclos             busca e substitui o retrato
//   pnpm --filter @ameciclo/db db:import-osm-paraciclos -- --dry-run só busca e relata
//
// Cada execução é uma transação (desfeita se qualquer contagem final não bater):
// se o Overpass devolver pouco demais — consulta que falhou em silêncio —, nada é
// gravado e o retrato anterior continua de pé. Agendado pelo Dagu
// (ops/dagu/dags/osm-paraciclos.yaml), semanal.

try {
  process.loadEnvFile();
} catch {}

const dryRun = process.argv.includes("--dry-run") || process.env.DRY_RUN === "true";
const connectionString = process.env.DATABASE_URL;
if (!connectionString && !dryRun) throw new Error("DATABASE_URL is not set (packages/db/.env)");
const contact = process.env.OVERPASS_CONTACT && !process.env.OVERPASS_CONTACT.startsWith("${") ? process.env.OVERPASS_CONTACT : undefined;
const log = (message: string) => console.log(`${new Date().toISOString()} ${message}`);

log("Extraindo o OpenStreetMap (município, bairros, estacionamentos, destinos, entradas, ruas)...");
const snapshot = await fetchParkingSnapshot({ contact, log });

log(
  `${snapshot.parking.length} estacionamentos, ${snapshot.neighborhoods.length} bairros, ` +
    `${snapshot.destinations.length} destinos, ${snapshot.entrances.length} entradas, ${snapshot.streets.length} eixos de rua (OSM de ${snapshot.timestamp})`,
);
if (snapshot.parking.length < MIN_PARKING || snapshot.streets.length < MIN_STREETS || snapshot.neighborhoods.length < MIN_NEIGHBORHOODS || snapshot.destinations.length < MIN_DESTINATIONS) {
  throw new Error(
    `Poucos elementos (${snapshot.parking.length} estacionamentos, ${snapshot.neighborhoods.length} bairros, ` +
      `${snapshot.destinations.length} destinos, ${snapshot.streets.length} ruas): resposta incompleta, nada foi gravado.`,
  );
}
if (dryRun) {
  console.log("Dry run: nada foi gravado.");
  process.exit(0);
}

const summary = await withDb(connectionString ?? "", (db) =>
  syncParking(db, snapshot, { triggeredBy: process.env.DAGU_SCHEDULER ? "dagu (osm-paraciclos)" : "db:import-osm-paraciclos", dryRun }),
);

const report = summary.report;
console.log(`Importação ${summary.runId} concluída (OSM de ${summary.osmTimestamp ?? "data desconhecida"}).`);
console.log(
  `estacionamentos: ${report.parking.total} no recorte, ${report.parking.inMunicipality} no município, ` +
    `${report.parking.withCapacity} com capacidade, ${report.parking.knownSpaces} vagas conhecidas`,
);
console.log(
  `bairros: ${report.neighborhoods.insideMunicipality} válidos (cobertura ${report.neighborhoods.coveragePercent?.toFixed(1) ?? "?"}% do município, ` +
    `${report.neighborhoods.overlaps} pares sobrepostos, ${report.neighborhoods.withoutParking} sem estacionamento)`,
);
console.log(`malha de ruas: ${report.streets.total} eixos no município, ${report.streets.kmInMunicipality.toFixed(0)} km`);
console.log(`destinos: ${report.destinations.total} no recorte, ${report.destinations.inMunicipality} no município`);
console.log(`entradas: ${report.entrances.associated} de ${report.entrances.extracted} associadas a destinos`);
if (report.provenDuplicateWays) console.log(`vias duplicadas de relações (fundidas): ${report.provenDuplicateWays}`);
if (report.possibleDuplicates) console.log(`atenção: ${report.possibleDuplicates} pares possivelmente duplicados (mesmo nome a até 2 m) — sinalizados, não fundidos`);
if (report.rejections.length) {
  console.log(`geometrias rejeitadas/bairros fora do município: ${report.rejections.length}`);
  for (const rejection of report.rejections.slice(0, 10)) console.log(`  ${rejection.osm}: ${rejection.reason}`);
}
