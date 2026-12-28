import assert from "node:assert/strict";
import test from "node:test";

import { analyzeVault } from "./vaultHealth.js";

const now = new Date().toISOString();
const login = (id, password_value, updated = now) => ({
  id,
  kind: "login",
  password_name: `entry ${id}`,
  password_value,
  updated,
});

test("flags weak, shared and old passwords, worst first", () => {
  const strong = "tR9#kLm2!vQx7Zp4";
  const { flagged, total } = analyzeVault([
    login(1, strong),
    login(2, "Mn5^pWs8*eFg3Ua1", "2020-01-01T00:00:00Z"),
    login(3, "abc123"),
    login(4, "abc123"),
    { ...login(5, "abc123"), kind: "note" },
  ]);
  assert.equal(total, 4);
  assert.deepEqual(
    flagged.map(({ entry, weak, sharedWith, stale }) => [
      entry.id,
      weak,
      sharedWith.map((other) => other.id),
      stale,
    ]),
    [
      [3, true, [4], false],
      [4, true, [3], false],
      [2, false, [], true],
    ]
  );
});
