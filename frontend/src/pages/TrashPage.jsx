import { useState } from "react";
import { ArrowRotateLeft, TrashBin } from "@gravity-ui/icons";
import { Button, Checkbox, Flex, Icon, PlaceholderContainer, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import ConfirmDialog from "../components/ConfirmDialog";
import Page from "../components/layout/Page";
import { useNotify } from "../hooks/useNotify";
import useShell from "../hooks/useShell";
import { canActOnEntry } from "../lib/entrySelection";

const TrashPage = () => {
  const { t, i18n } = useTranslation();
  const { notify } = useNotify();
  const { compact, size } = useShell();
  const trash = useStoreState((state) => state.nedraModels.passwords.trash);
  const { bulkRestore, bulkPurge } = useStoreActions((actions) => actions.nedraModels.passwords);
  const [selection, setSelection] = useState(() => new Set());
  const [purging, setPurging] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = trash.filter((entry) => selection.has(entry.id));
  const targets = selected.length ? selected : trash.filter(canActOnEntry);

  const restore = async (entries) => {
    setBusy(true);
    try {
      await bulkRestore(entries);
      setSelection(new Set());
      notify(t("vault.messages.restored", { count: entries.length }), { theme: "success" });
    } catch (requestError) {
      notify(requestError.message, { theme: "danger" });
    } finally {
      setBusy(false);
    }
  };
  const purge = async () => {
    setBusy(true);
    setError("");
    try {
      await bulkPurge(purging);
      notify(t("vault.messages.permanentlyDeleted", { count: purging.length }), {
        theme: "success",
      });
      setSelection(new Set());
      setPurging(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t("places.trash")}>
      {trash.length === 0 ? (
        <PlaceholderContainer size="s" direction="column" title={t("trash.empty")} />
      ) : (
        <>
          <Flex gap="spacing-2" wrap="wrap">
            <Button
              size={size}
              view="outlined"
              disabled={busy || !targets.length}
              onClick={() => restore(targets)}
            >
              <Icon data={ArrowRotateLeft} />
              {selected.length
                ? t("trash.restoreSelected", { count: selected.length })
                : t("trash.restoreAll")}
            </Button>
            <Button
              size={size}
              view="outlined-danger"
              disabled={busy || !targets.length}
              onClick={() => setPurging(targets)}
            >
              <Icon data={TrashBin} />
              {selected.length
                ? t("trash.deleteSelected", { count: selected.length })
                : t("trash.deleteAll")}
            </Button>
          </Flex>
          <Flex role="list" aria-label={t("places.trash")} direction="column" gap="spacing-2">
            {trash.map((entry) => (
              <Flex
                key={entry.id}
                role="listitem"
                alignItems="center"
                gap="spacing-3"
                minHeight="44px"
                minWidth="0"
              >
                <Checkbox
                  size="l"
                  checked={selection.has(entry.id)}
                  disabled={busy || !canActOnEntry(entry)}
                  controlProps={{
                    "aria-label": t("vault.bulk.selectEntry", { name: entry.password_name }),
                  }}
                  onUpdate={() => {
                    const next = new Set(selection);
                    if (!next.delete(entry.id)) next.add(entry.id);
                    setSelection(next);
                  }}
                />
                <Flex direction="column" flexGrow={1} minWidth="0">
                  <Text wordBreak="break-word">{entry.password_name}</Text>
                  <Text variant="caption-2" color="secondary" wordBreak="break-word">
                    {[
                      entry.username,
                      entry.deleted &&
                        t("trash.deletedAt", {
                          date: new Date(entry.deleted).toLocaleDateString(i18n.resolvedLanguage),
                        }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </Flex>
                {canActOnEntry(entry) && (
                  <Button
                    size={size}
                    view="flat"
                    disabled={busy}
                    title={t("common.actions.restore")}
                    aria-label={`${t("common.actions.restore")}: ${entry.password_name}`}
                    onClick={() => restore([entry])}
                  >
                    <Icon data={ArrowRotateLeft} />
                    {!compact && t("common.actions.restore")}
                  </Button>
                )}
              </Flex>
            ))}
          </Flex>
        </>
      )}
      <ConfirmDialog
        open={Boolean(purging)}
        title={t("trash.confirmTitle", { count: purging?.length ?? 0 })}
        confirmText={t("common.actions.deleteForever")}
        confirmColor="error"
        pending={busy}
        error={error}
        onClose={() => {
          setPurging(null);
          setError("");
        }}
        onConfirm={purge}
      >
        {purging?.length === 1
          ? t("trash.confirmOne", { name: purging[0].password_name })
          : t("trash.confirmMany")}
      </ConfirmDialog>
    </Page>
  );
};

export default TrashPage;
