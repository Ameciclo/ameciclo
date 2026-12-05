// Harness dos testes espaciais do observatório: um banco de testes dedicado com as
// tabelas da migração do módulo, criado aqui e ignorado quando não há PostGIS
// disponível (o CI não tem banco; localmente o docker-compose sobe um).
//
// As fixtures são sintéticas e calculáveis à mão — nunca números de Recife
// inventados (PRD §11): coordenadas nominais em metros convertidas para graus
// pelas séries de comprimento de grau, de modo que as distâncias medidas no
// EPSG:31985 fiquém a centímetros dos valores nominais (AC-30).

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";

import { relations } from "../relations";
import type { Db } from "../index";

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.TEST_DATABASE_URL ?? "postgres://ameciclo:ameciclo@localhost:5434/ameciclo_parking_test";

/** O host do banco de testes responde? (CI não tem PostGIS: pula os testes.) */
export async function spatialDbAvailable(): Promise<boolean> {
  const parsed = new URL(url);
  const host = parsed.hostname;
  const port = Number(parsed.port || 5432);
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(1200);
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    const fail = () => resolve(false);
    socket.on("timeout", fail);
    socket.on("error", fail);
  });
}

async function ensureDatabase(): Promise<void> {
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace("/", "");
  const server = new Client({ connectionString: `${parsed.protocol}//${parsed.username}:${decodeURIComponent(parsed.password)}@${parsed.hostname}:${parsed.port || 5432}/postgres` });
  await server.connect();
  const exists = await server.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (exists.rowCount === 0) await server.query(`CREATE DATABASE "${dbName}"`);
  await server.end();
}

/** Aplica as migrações de que os testes precisam: as tabelas de ciclovias (para a
 * rede cicloviária, que o observatório reutiliza) e as do próprio observatório. */
function migrationsForTests(): string[] {
  const drizzleDir = join(here, "..", "..", "drizzle");
  const folders = readdirSync(drizzleDir).sort();
  const wanted = folders.filter((name) => /_cycling_infra$|_cycling_stretch$|_cycling_dual_carriageway$|_parking_observatory$/.test(name));
  if (!wanted.some((name) => name.endsWith("_parking_observatory"))) {
    throw new Error("migration do observatório não encontrada em packages/db/drizzle");
  }
  return wanted.flatMap((name) =>
    readFileSync(join(drizzleDir, name, "migration.sql"), "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export type SpatialDb = { db: Db; client: Client; close: () => Promise<void> };

/** Banco de testes pronto: extensão PostGIS + DDL do módulo + drizzle por cima. */
export async function openSpatialDb(): Promise<SpatialDb> {
  await ensureDatabase();
  const client = new Client({ connectionString: url });
  await client.connect();
  // Banco de testes dedicado: schema novo a cada execução (a extensão volta logo abaixo).
  await client.query("DROP SCHEMA public CASCADE");
  await client.query("CREATE SCHEMA public");
  await client.query("CREATE EXTENSION postgis");
  for (const statement of migrationsForTests()) await client.query(statement);
  return {
    client,
    db: drizzle({ client, relations }),
    close: async () => {
      await client.end();
    },
  };
}

// ---------------------------------------------------------------------------
// Fixtures: coordenadas nominais em metros ao redor de um ponto do Recife.
// ---------------------------------------------------------------------------

export const FIXTURE_CENTER = { lon: -34.9, lat: -8.05 };

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// Séries de comprimento de um grau (submetro em 2 km).
export const M_PER_DEG_LAT =
  111132.92 - 559.82 * Math.cos(2 * radians(FIXTURE_CENTER.lat)) + 1.175 * Math.cos(4 * radians(FIXTURE_CENTER.lat));
export const M_PER_DEG_LON =
  (111412.84 * Math.cos(radians(FIXTURE_CENTER.lat)) - 93.5 * Math.cos(3 * radians(FIXTURE_CENTER.lat)) + 0.118 * Math.cos(5 * radians(FIXTURE_CENTER.lat)));

/** (leste_m, norte_m) nominais → [lon, lat]. */
export function at(eastM: number, northM: number): [number, number] {
  return [FIXTURE_CENTER.lon + eastM / M_PER_DEG_LON, FIXTURE_CENTER.lat + northM / M_PER_DEG_LAT];
}

export const atPoint = (eastM: number, northM: number) => ({ lat: at(eastM, northM)[1]!, lon: at(eastM, northM)[0]! });
