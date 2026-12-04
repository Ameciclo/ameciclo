import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filterBudgetActions } from "./filter.ts";

const catalog = JSON.parse(readFileSync(new URL("../../../../../packages/db/src/budget-catalog-seed.json", import.meta.url), "utf8"));

test("filtra propostas por ano, modo e inclusão sem inventar registros", () => {
  const rows = filterBudgetActions(catalog, { ente: "recife", ano: 2026, modo: "bicicleta", status: "incluída" });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.exercicio === 2026 && row.modos_propostos.includes("bicicleta") && row.inclusao_proposta === "incluída"));
  assert.equal(filterBudgetActions(catalog, { ente: "pe" }).length, 0);
});

test("busca o nome de uma subação sem alterar ação pai", () => {
  const rows = filterBudgetActions(catalog, { busca: "expansão da malha cicloviária" });
  assert.ok(rows.some((row) => row.subacao_codigo === "00341"));
  assert.ok(rows.every((row) => row.acao_codigo === "1.563"));
});
