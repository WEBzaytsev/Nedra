import assert from "node:assert/strict";
import test from "node:test";

import { matchesSearch } from "./entryFilters.js";
import { sameForm, toForm, toPayload } from "./entryForm.js";

const entry = {
  password_name: "Bank",
  kind: "login",
  username: "anna",
  password_value: " keep spaces ",
  url: null,
  totp_secret: null,
  description: null,
  tags: ["home", "money"],
  custom_fields: [{ label: "PIN", value: "0000", hidden: true }],
  folder: "Finance",
  folder_id: 3,
  favorite: true,
};

test("an unchanged form saves the same entry", () => {
  assert.deepEqual(toPayload(toForm(entry)), entry);
  assert.ok(sameForm(toForm(entry), toForm(structuredClone(entry))));
});

test("tags are trimmed and unique, unnamed fields are dropped", () => {
  const form = { ...toForm(entry), tags: " a, b ,a,, " };
  form.custom_fields.push({ label: " ", value: "x", hidden: false });
  const payload = toPayload(form);
  assert.deepEqual(payload.tags, ["a", "b"]);
  assert.equal(payload.custom_fields.length, 1);
});

test("a note keeps no login fields", () => {
  const payload = toPayload({ ...toForm(entry), kind: "note" });
  assert.equal(payload.username, null);
  assert.equal(payload.url, null);
});

test("search needs every word and never looks into the password", () => {
  assert.ok(matchesSearch(entry, "ban ANNA"));
  assert.ok(!matchesSearch(entry, "bank boris"));
  assert.ok(!matchesSearch(entry, "spaces"));
});
