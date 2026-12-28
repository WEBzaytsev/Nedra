import assert from "node:assert/strict";
import test from "node:test";

import { canActOnEntry, commonOwnerFolders } from "./entrySelection.js";

test("only owned and writable entries can be changed", () => {
  assert.deepEqual(
    ["owner", "write", "read", "unknown"].map((access) => canActOnEntry({ access })),
    [true, true, false, false]
  );
});

test("mixed owners cannot be moved into another owner's folder", () => {
  const folders = [
    { id: 10, owner_id: 7 },
    { id: 11, owner_id: 8 },
  ];
  assert.deepEqual(commonOwnerFolders([{ owner_id: 7 }], folders), [folders[0]]);
  assert.deepEqual(commonOwnerFolders([{ owner_id: 7 }, { owner_id: 8 }], folders), []);
});
