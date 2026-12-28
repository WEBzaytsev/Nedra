export const ENTRY_FILTERS = [
  { key: "logins", labelKey: "vault.filters.logins", test: (entry) => entry.kind !== "note" },
  { key: "notes", labelKey: "vault.filters.secureNotes", test: (entry) => entry.kind === "note" },
  { key: "totp", labelKey: "vault.filters.totp", test: (entry) => Boolean(entry.totp_secret) },
  {
    key: "attachments",
    labelKey: "vault.filters.attachments",
    test: (entry) => (entry.attachment_count ?? 0) > 0,
  },
];

const byName = (first, second) => first.password_name.localeCompare(second.password_name);

export const ENTRY_SORTS = {
  name: byName,
  created: (first, second) => new Date(second.created) - new Date(first.created),
  updated: (first, second) => new Date(second.updated) - new Date(first.updated),
};

export const matchesSearch = (entry, query) => {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [entry.password_name, entry.username, entry.url, entry.folder, ...(entry.tags ?? [])]
    .filter(Boolean)
    .join("\n")
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
};
