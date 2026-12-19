import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const workspace = readFileSync("shared/web/workspace.mjs", "utf8");
const classic = readFileSync("shared/classic/shell.mjs", "utf8");
const next = readFileSync("shared/next/shell.mjs", "utf8");
test("all fresh workspaces initialize without seeded products", () => {
  assert.match(workspace, /connect\(app, \[]\)/);
  assert.doesNotMatch(workspace, /sample\(bev\)/);
});
test("ZIP download control is absent from the application header", () => {
  assert.doesNotMatch(workspace, /Download ZIP/);
  assert.doesNotMatch(classic, /c\.download/);
  assert.doesNotMatch(next, /c\.download/);
});
test("Reset workspace is available in native and browser settings", () => {
  assert.match(workspace, /row\(\"Reset\", \"Reset workspace/);
  assert.ok(workspace.includes('if (k === "Reset")'));
});
test("product deletion is exposed and has ledger-level safeguards", () => {
  assert.ok(workspace.includes('"delete:" + type'));
  assert.match(workspace, /confirm-delete/);
  assert.match(workspace, /BulkDelete/);
  assert.match(workspace, /ConfirmBulkDelete/);
  assert.match(readFileSync("shared/web/ledger.mjs", "utf8"), /Remove or use the remaining stock/);
});
