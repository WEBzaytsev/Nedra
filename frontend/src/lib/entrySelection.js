export const canActOnEntry = (entry) => entry.access === "owner" || entry.access === "write";

export const commonOwnerFolders = (entries, folders) => {
  const owners = new Set(entries.map((entry) => entry.owner_id));
  return owners.size === 1 ? folders.filter((folder) => owners.has(folder.owner_id)) : [];
};
