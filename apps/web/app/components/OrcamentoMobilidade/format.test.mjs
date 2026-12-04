import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetCurrency } from "./format.ts";

test("mostra valores da pesquisa sem arredondamento e distingue dados ausentes", () => {
  assert.equal(budgetCurrency("215800000.00"), "R$ 215.800.000,00");
  assert.equal(budgetCurrency("12345678901234567890.98"), "R$ 12.345.678.901.234.567.890,98");
  assert.equal(budgetCurrency("-1234.56"), "R$ -1.234,56");
  assert.equal(budgetCurrency(null), null);
  assert.equal(budgetCurrency("100,00"), null);
});
