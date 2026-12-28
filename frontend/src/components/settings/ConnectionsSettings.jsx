import { useCallback, useState } from "react";
import { Display, Puzzle } from "@gravity-ui/icons";
import { Button, Flex, Icon, Label, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import apiClient from "../../api/client";
import useResource from "../../hooks/useResource";
import useShell from "../../hooks/useShell";
import { errorDetail } from "../../lib/http";
import ConfirmDialog from "../ConfirmDialog";
import { Section } from "../layout/Page";
import { Failure, Loading } from "../layout/State";
import RenameForm from "../RenameForm";

const NAME_MAX = 64;
const KIND_ICON = { desktop: Display, extension: Puzzle };
const STATE_THEME = { active: "success", password_needed: "warning", revoked: "danger" };

const ConnectionsSettings = () => {
  const { t, i18n } = useTranslation();
  const { size } = useShell();
  const [editing, setEditing] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const request = useCallback(
    async (operation, fallback) => {
      try {
        return (await operation()).data;
      } catch (error) {
        throw new Error(await errorDetail(error, t(fallback)));
      }
    },
    [t]
  );
  const load = useCallback(async () => {
    const data = await request(() => apiClient.get("/connections"), "connections.loadError");
    return data.toSorted((a, b) => (a.state === "revoked") - (b.state === "revoked"));
  }, [request]);
  const { data: items, error, busy, reload, run } = useResource(load);
  const date = (value) =>
    new Date(value).toLocaleString(i18n.resolvedLanguage, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const others = items?.some((item) => !item.current && item.state !== "revoked");

  return (
    <Section title={t("connections.title")} description={t("connections.description")}>
      {error && <Failure message={error} onRetry={reload} />}
      {!items && !error && <Loading />}
      {items?.length === 0 && <Text color="secondary">{t("connections.empty")}</Text>}
      {items?.length > 0 && (
        <Flex
          role="list"
          aria-label={t("connections.title")}
          direction="column"
          gap="spacing-5"
          minWidth="0"
        >
          {items.map((item) => (
            <Flex key={item.id} role="listitem" gap="spacing-3" minWidth="0">
              <Icon
                aria-label={t(`connections.kind.${item.kind}`)}
                role="img"
                data={KIND_ICON[item.kind]}
                size={20}
              />
              <Flex direction="column" gap="spacing-2" flexGrow={1} minWidth="0">
                <Flex alignItems="center" gap="spacing-2" wrap="wrap">
                  <Text wordBreak="break-word">{item.name}</Text>
                  {item.current && <Label>{t("connections.thisWindow")}</Label>}
                  <Label theme={STATE_THEME[item.state]}>
                    {t(`connections.state.${item.state}`)}
                  </Label>
                </Flex>
                <Text color="secondary">
                  {t("connections.created", { date: date(item.created) })}
                  {" · "}
                  {t("connections.lastUsed", { date: date(item.last_used) })}
                </Text>
                {editing === item.id && (
                  <RenameForm
                    label={t("connections.nameLabel")}
                    value={item.name}
                    maxLength={NAME_MAX}
                    busy={busy}
                    onSave={async (name) => {
                      const saved = await run(() =>
                        request(
                          () => apiClient.patch(`/connections/${item.id}`, { name }),
                          "connections.renameError"
                        )
                      );
                      if (saved) setEditing(null);
                    }}
                  />
                )}
                {item.state !== "revoked" && (
                  <Flex gap="spacing-2" wrap="wrap">
                    <Button
                      size={size}
                      view="outlined"
                      aria-label={t("connections.renameFor", { name: item.name })}
                      aria-expanded={editing === item.id}
                      onClick={() => setEditing(editing === item.id ? null : item.id)}
                    >
                      {t("connections.rename")}
                    </Button>
                    <Button
                      size={size}
                      view="flat-danger"
                      aria-label={t("connections.revokeFor", { name: item.name })}
                      onClick={() => setRevoking({ id: item.id, name: item.name })}
                    >
                      {t("connections.revoke")}
                    </Button>
                  </Flex>
                )}
              </Flex>
            </Flex>
          ))}
        </Flex>
      )}
      {others && (
        <Flex>
          <Button size={size} view="outlined-danger" onClick={() => setRevoking({ id: null })}>
            {t("connections.revokeOthers")}
          </Button>
        </Flex>
      )}
      <ConfirmDialog
        open={Boolean(revoking)}
        title={t(revoking?.id ? "connections.revokeTitle" : "connections.revokeOthersTitle")}
        confirmText={t("connections.revoke")}
        confirmColor="error"
        pending={busy}
        onClose={() => setRevoking(null)}
        onConfirm={async () => {
          await run(() =>
            request(
              () => apiClient.delete(revoking.id ? `/connections/${revoking.id}` : "/connections"),
              "connections.revokeError"
            )
          );
          setRevoking(null);
        }}
      >
        {revoking?.id
          ? t("connections.revokeMessage", { name: revoking.name })
          : t("connections.revokeOthersMessage")}
      </ConfirmDialog>
    </Section>
  );
};

export default ConnectionsSettings;
