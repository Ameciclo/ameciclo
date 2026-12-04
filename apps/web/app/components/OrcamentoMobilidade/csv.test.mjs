import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "./csv.ts";

test("exportação escapa fórmulas e aspas", () => {
  assert.equal(csvCell('  =SUM(1,1)'), '"\'  =SUM(1,1)"');
  assert.equal(csvCell('\t+1'), '"\'\t+1"');
  assert.equal(csvCell('ação "a"'), '"ação ""a"""');
  assert.equal(csvCell(null), '""');
});
