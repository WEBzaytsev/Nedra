import { useContext, useMemo } from "react";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import { duplicateEntryName } from "../lib/entryActions";
import { generateTotp } from "../lib/totp";
import { IS_DESKTOP, openExternal } from "../platform";
import useClipboard from "./useClipboard";
import { useNotify } from "./useNotify";
import { WorkspaceContext } from "./WorkspaceContext";

const UNDO_MS = 10_000;

export default function useEntryActions() {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const copy = useClipboard();
  const workspace = useContext(WorkspaceContext);
  const passwords = useStoreState((state) => state.nedraModels.passwords.passwords);
  const { toggleFavorite, bulkTrash, undoBulkTrash, bulkMove, undoBulkMove } = useStoreActions(
    (actions) => actions.nedraModels.passwords
  );

  return useMemo(() => {
    const attempt = async (operation) => {
      try {
        await operation();
        return true;
      } catch (error) {
        notify(error.message, { theme: "danger" });
        return false;
      }
    };
    const notifyUndo = (message, undo) =>
      notify(message, {
        theme: "success",
        autoHiding: UNDO_MS,
        actions: [{ label: t("vault.bulk.undo"), onClick: () => attempt(undo) }],
      });
    return {
      copy,
      copyTotp: (entry) =>
        generateTotp(entry.totp_secret).then(copy, () =>
          notify(t("totp.invalid"), { theme: "danger" })
        ),
      openWebsite: ({ url }) => {
        const address = /^https?:\/\//i.test(url) ? url : `https://${url}`;
        if (IS_DESKTOP) openExternal(address).catch(() => {});
        else window.open(address, "_blank", "noopener,noreferrer");
      },
      toggleFavorite: (entry) =>
        attempt(() =>
          toggleFavorite({ passwordName: entry.password_name, favorite: !entry.favorite })
        ),
      trash: (entries) =>
        attempt(async () => {
          const { entries: receipt } = await bulkTrash(entries);
          notifyUndo(t("vault.messages.movedToTrash", { count: receipt.length }), () =>
            undoBulkTrash(receipt)
          );
        }),
      move: (entries, folderId) =>
        attempt(async () => {
          const moved = entries.filter((entry) => (entry.folder_id ?? null) !== folderId);
          if (!moved.length) return;
          await bulkMove({ entries: moved, folderId });
          notifyUndo(t("vault.messages.moved", { count: moved.length }), () =>
            undoBulkMove(
              moved.map((entry) => ({
                entry_id: entry.id,
                folder_id: entry.folder_id,
                moved_to_folder_id: folderId,
              }))
            )
          );
        }),
      prepareDuplicate: (entry) => {
        workspace.current.prefill = {
          ...entry,
          password_name: duplicateEntryName(
            entry.password_name,
            passwords.map((item) => item.password_name),
            t("vault.context.copySuffix")
          ),
          favorite: false,
        };
      },
    };
  }, [
    bulkMove,
    bulkTrash,
    copy,
    notify,
    passwords,
    t,
    toggleFavorite,
    undoBulkMove,
    undoBulkTrash,
    workspace,
  ]);
}
