export const EMPTY_FORM = {
  password_name: "",
  kind: "login",
  username: "",
  password_value: "",
  url: "",
  totp_secret: "",
  description: "",
  tags: "",
  custom_fields: [],
  folder: "",
  folder_id: null,
  favorite: false,
  shares: [],
};

export const toForm = (entry) => ({
  password_name: entry?.password_name ?? "",
  kind: entry?.kind ?? "login",
  username: entry?.username ?? "",
  password_value: entry?.password_value ?? "",
  url: entry?.url ?? "",
  totp_secret: entry?.totp_secret ?? "",
  description: entry?.description ?? "",
  tags: Array.isArray(entry?.tags) ? entry.tags.join(", ") : (entry?.tags ?? ""),
  custom_fields: (entry?.custom_fields ?? []).map((field) => ({
    label: field.label ?? "",
    value: field.value ?? "",
    hidden: Boolean(field.hidden),
  })),
  folder: entry?.folder ?? "",
  folder_id: entry?.folder_id ?? null,
  favorite: entry?.favorite ?? false,
  // Only a new entry carries them: {userId, username, permission, expiresAt}.
  shares: entry?.shares ?? [],
});

export const sameForm = (first, second) => JSON.stringify(first) === JSON.stringify(second);

export const toPayload = (form) => {
  const note = form.kind === "note";
  const optional = (value) => (note ? null : value.trim() || null);
  return {
    password_name: form.password_name.trim(),
    kind: form.kind,
    username: optional(form.username),
    password_value: form.password_value,
    url: optional(form.url),
    totp_secret: optional(form.totp_secret),
    description: optional(form.description),
    tags: [
      ...new Set(
        form.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean)
      ),
    ],
    custom_fields: form.custom_fields
      .map((field) => ({ ...field, label: field.label.trim() }))
      .filter((field) => field.label),
    folder: form.folder.trim() || null,
    folder_id: form.folder_id,
    favorite: form.favorite,
  };
};
