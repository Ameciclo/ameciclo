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

test("filtros de programa, órgão, nível e situação não inventam revisão", () => {
  const rows = filterBudgetActions(catalog, { ente: "recife", ano: 2026, programa: "1304", orgao: "5011", nivel: "acao", revisao: "ia_nao_verificada" });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.programa_codigo === "1304" && row.orgao_codigo === "5011" && row.nivel === "acao" && row.status_revisao === "ia_nao_verificada"));
  assert.equal(filterBudgetActions(catalog, { revisao: "outras" }).length, 0);
});

test("validação humana ausente conta como pendente e não esconde registro", () => {
  const rows = filterBudgetActions(catalog, { ente: "recife", ano: 2026, validacao: "pendente" });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => (row.status_validacao_humana ?? "pendente") === "pendente"));
  assert.equal(filterBudgetActions(catalog, { validacao: "aprovada" }).length, 0);
});
