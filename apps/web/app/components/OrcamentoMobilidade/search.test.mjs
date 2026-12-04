import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { budgetSearchSchema } from "./search.ts";

test("filtros sobrevivem ao compartilhamento da URL", () => {
  const filters = { ente: "pe", ano: 2026, etapa: "liquidado", modo: "bicicleta", status: "pendente", busca: "ciclovia" };
  assert.deepEqual(budgetSearchSchema.parse(defaultParseSearch(defaultStringifySearch(filters))), filters);
});

test("parâmetros inválidos não impedem a abertura da página", () => {
  const filters = budgetSearchSchema.parse(defaultParseSearch("?ente=outro&ano=abc&etapa=invalida&modo=invalido&status=invalido"));
  assert.equal(filters.ente, undefined);
  assert.equal(filters.ano, undefined);
  assert.equal(filters.etapa, undefined);
  assert.equal(filters.modo, undefined);
  assert.equal(filters.status, undefined);
});
