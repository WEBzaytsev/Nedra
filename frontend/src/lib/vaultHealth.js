import { getPasswordStrength } from "./passwordStrength.js";

const STALE_DAYS = 365;

const ageInDays = (updated) =>
  updated ? (Date.now() - new Date(updated).getTime()) / 86_400_000 : 0;

// Entries that need attention, worst first: { entry, weak, sharedWith, stale }.
export const analyzeVault = (passwords) => {
  const logins = passwords.filter((entry) => entry.kind !== "note");
  const byValue = Map.groupBy(logins, (entry) => entry.password_value);
  const severity = (item) =>
    (item.weak ? 4 : 0) + (item.sharedWith.length ? 2 : 0) + (item.stale ? 1 : 0);
  const flagged = logins
    .map((entry) => ({
      entry,
      weak: (getPasswordStrength(entry.password_value)?.level ?? 5) <= 2,
      sharedWith: byValue.get(entry.password_value).filter((other) => other !== entry),
      stale: ageInDays(entry.updated) > STALE_DAYS,
    }))
    .filter((item) => severity(item) > 0)
    .sort(
      (first, second) =>
        severity(second) - severity(first) ||
        first.entry.password_name.localeCompare(second.entry.password_name)
    );
  return { flagged, total: logins.length };
};
