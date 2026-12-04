import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { centsToDecimal, modeGroups, modeSample } from "./modes.ts";

const catalog = JSON.parse(readFileSync(new URL("../../../../../packages/db/src/budget-catalog-seed.json", import.meta.url), "utf8"));

test("soma em centavos exatos, sem ponto flutuante", () => {
  assert.equal(centsToDecimal(101n), "1.01");
  assert.equal(centsToDecimal(-5n), "-0.05");
  assert.equal(centsToDecimal(21580000000n), "215800000.00");
});

test("distribuição por modo soma só a amostra com valor documentado", () => {
  const sample = modeSample(catalog.classificacoes, "recife", 2026);
  assert.ok(sample.rows.length > 0);
  assert.ok(sample.withValue > 0);
  assert.ok(sample.totalProposals >= sample.withValue);
  const multimodal = sample.rows.find((row) => row.mode === "multimodal_nao_desagregado");
  assert.ok(multimodal);
  assert.equal(multimodal.sum, "215800000.00");
  // A subação nunca herda o valor da ação: bicicleta aparece com contagem, sem soma inventada.
  const bicicleta = sample.rows.find((row) => row.mode === "bicicleta");
  assert.ok(bicicleta);
  assert.equal(bicicleta.count > 0 && bicicleta.sum === null, true);
});

test("agrupamento separa ativa+coletivo de individual motorizado sem dividir mistos", () => {
  const sample = modeSample(catalog.classificacoes, "recife", 2026);
  const groups = modeGroups(sample);
  const motorizado = groups.find((g) => g.key === "individual_motorizado");
  assert.equal(motorizado?.count ?? 0, 0);
  const ativa = groups.find((g) => g.key === "ativa_coletivo");
  assert.ok(ativa && ativa.count > 0);
  const misto = groups.find((g) => g.key === "misto");
  assert.ok(misto && misto.count > 0 && misto.sum === "215815000.00");
  const somaGrupos = groups.reduce((acc, g) => acc + (g.cents ?? 0n), 0n);
  const somaModos = sample.rows.reduce((acc, r) => acc + (r.cents ?? 0n), 0n);
  assert.equal(somaGrupos, somaModos);
});

test("pernambuco sem classificações não gera distribuição fictícia", () => {
  const sample = modeSample(catalog.classificacoes, "pe", 2026);
  assert.equal(sample.rows.length, 0);
  assert.equal(sample.sampleTotal, null);
  assert.equal(modeGroups(sample).length, 0);
});
