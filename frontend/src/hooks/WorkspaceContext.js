import { createContext } from "react";

// Per-session values that must reach neither the address nor browser storage:
// a search carried to another place, unsaved edits by entry id, the content for the next new entry, a just-issued service token.
export const createWorkspace = () => ({
  sort: "name",
  search: "",
  edits: new Map(),
  prefill: null,
  serviceToken: null,
});

export const WorkspaceContext = createContext(null);
