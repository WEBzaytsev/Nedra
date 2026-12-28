import { useCallback, useEffect, useId, useState } from "react";
import { Display, Puzzle } from "@gravity-ui/icons";
import {
  Alert,
  Button,
  Flex,
  Icon,
  Label,
  PlaceholderContainer,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import apiClient from "../api/client";
import { errorDetail } from "../lib/http";
import ConfirmDialog from "./ConfirmDialog";
import Dialog from "./TaskSurface";

const NAME_MAX = 64;
const KIND_ICON = { desktop: Display, extension: Puzzle };
const STATE_THEME = { active: "success", password_needed: "warning", revoked: "danger" };

const ConnectionsDialog = ({ open, onClose }) => {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const { data } = await apiClient.get("/connections");
      setItems(data.toSorted((a, b) => (a.state === "revoked") - (b.state === "revoked")));
    } catch (err) {
      setError(await errorDetail(err, t("connections.loadError")));
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    setItems(null);
    setEditing(null);
    setConfirm(null);
    void load();
  }, [open, load]);

  // Run one change, then reload the list so every state comes from the server.
  const apply = async (request, failure) => {
    setBusy(true);
    setError("");
    try {
      await request();
      setEditing(null);
      setConfirm(null);
      await load();
    } catch (err) {
      setError(await errorDetail(err, t(failure)));
    } finally {
      setBusy(false);
    }
  };

  const rename = () =>
    apply(
      () => apiClient.patch(`/connections/${editing.id}`, { name: editing.name.trim() }),
      "connections.renameError"
    );
  const revoke = () =>
    apply(
      () =>
        confirm.id
          ? apiClient.delete(`/connections/${confirm.id}`)
          : apiClient.delete("/connections"),
      "connections.revokeError"
    );

  const date = (value) => new Date(value).toLocaleString(i18n.resolvedLanguage);
  const others = items?.some((item) => !item.current && item.state !== "revoked");

  return (
    <>
      <Dialog
        aria-labelledby={titleId}
        contentOverflow="auto"
        fullWidth
        hasCloseButton={false}
        maxWidth="m"
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !busy) onClose();
        }}
        open={open}
      >
        <Dialog.Header caption={t("connections.title")} id={titleId} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-4" minWidth="0">
            <Text color="secondary">{t("connections.description")}</Text>
            {error && !confirm && (
              <Flex direction="column" minWidth="0" role="alert">
                <Alert
                  message={error}
                  size="s"
                  theme="danger"
                  actions={
                    items === null ? (
                      <Button size="xl" onClick={load}>
                        {t("common.actions.retry")}
                      </Button>
                    ) : undefined
                  }
                />
              </Flex>
            )}
            {items === null && !error && <Text role="status">{t("common.labels.loading")}</Text>}
            {items?.length === 0 && (
              <PlaceholderContainer size="s" direction="column" title={t("connections.empty")} />
            )}
            {items?.length > 0 && (
              <Flex aria-labelledby={titleId} direction="column" gap="spacing-4" role="list">
                {items.map((item) => {
                  const revoked = item.state === "revoked";
                  const renaming = editing?.id === item.id;
                  return (
                    <Flex
                      alignItems="flex-start"
                      gap="spacing-3"
                      key={item.id}
                      minWidth="0"
                      role="listitem"
                    >
                      <Icon
                        aria-label={t(`connections.kind.${item.kind}`)}
                        data={KIND_ICON[item.kind]}
                        role="img"
                        size={20}
                      />
                      <Flex direction="column" gap="spacing-2" minWidth="0" width="100%">
                        {renaming ? (
                          <Flex
                            as="form"
                            gap="spacing-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              if (editing.name.trim() && !busy) rename();
                            }}
                          >
                            <TextInput
                              autoFocus
                              controlProps={{ "aria-label": t("connections.nameLabel") }}
                              disabled={busy}
                              maxLength={NAME_MAX}
                              onKeyDown={(event) => event.key === "Escape" && setEditing(null)}
                              onUpdate={(name) => setEditing({ id: item.id, name })}
                              size="l"
                              value={editing.name}
                            />
                            <Button
                              disabled={busy || !editing.name.trim()}
                              size="l"
                              type="submit"
                              view="action"
                            >
                              {t("common.actions.save")}
                            </Button>
                            <Button disabled={busy} onClick={() => setEditing(null)} size="l">
                              {t("common.actions.cancel")}
                            </Button>
                          </Flex>
                        ) : (
                          <Flex alignItems="center" gap="spacing-2" wrap>
                            <Text variant="subheader-1" wordBreak="break-word">
                              {item.name}
                            </Text>
                            {item.current && <Label size="s">{t("connections.thisWindow")}</Label>}
                            <Label size="s" theme={STATE_THEME[item.state]}>
                              {t(`connections.state.${item.state}`)}
                            </Label>
                          </Flex>
                        )}
                        <Text color="secondary" variant="caption-2">
                          {t("connections.created", { date: date(item.created) })}
                          {" · "}
                          {t("connections.lastUsed", { date: date(item.last_used) })}
                        </Text>
                        {!revoked && !renaming && (
                          <Flex gap="spacing-2" wrap>
                            <Button
                              aria-label={t("connections.renameFor", { name: item.name })}
                              disabled={busy}
                              onClick={() => setEditing({ id: item.id, name: item.name })}
                              size="m"
                            >
                              {t("connections.rename")}
                            </Button>
                            <Button
                              aria-label={t("connections.revokeFor", { name: item.name })}
                              disabled={busy}
                              onClick={() => setConfirm({ id: item.id, name: item.name })}
                              size="m"
                              view="outlined-danger"
                            >
                              {t("connections.revoke")}
                            </Button>
                          </Flex>
                        )}
                      </Flex>
                    </Flex>
                  );
                })}
              </Flex>
            )}
            {others && (
              <Button
                disabled={busy}
                onClick={() => setConfirm({ id: null })}
                size="l"
                view="outlined-danger"
                width="max"
              >
                {t("connections.revokeOthers")}
              </Button>
            )}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer onClickButtonCancel={onClose} textButtonCancel={t("common.actions.close")} />
      </Dialog>
      <ConfirmDialog
        confirmColor="error"
        confirmText={t("connections.revoke")}
        error={confirm ? error : ""}
        onClose={() => setConfirm(null)}
        onConfirm={revoke}
        open={Boolean(confirm)}
        pending={busy}
        title={t(confirm?.id ? "connections.revokeTitle" : "connections.revokeOthersTitle")}
      >
        {confirm?.id
          ? t("connections.revokeMessage", { name: confirm.name })
          : t("connections.revokeOthersMessage")}
      </ConfirmDialog>
    </>
  );
};

export default ConnectionsDialog;
