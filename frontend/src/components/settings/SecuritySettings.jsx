import { useCallback, useState } from "react";
import { Alert, Button, Flex, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import apiClient from "../../api/client";
import useClipboard from "../../hooks/useClipboard";
import { useNotify } from "../../hooks/useNotify";
import useResource from "../../hooks/useResource";
import useShell from "../../hooks/useShell";
import { errorDetail } from "../../lib/http";
import { Section } from "../layout/Page";
import { Failure, Loading } from "../layout/State";
import PasswordField from "../PasswordField";
import MasterPasswordForm from "./MasterPasswordForm";

const RecoveryCode = () => {
  const { t } = useTranslation();
  const { size } = useShell();
  const copy = useClipboard();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const request = useCallback(
    async (options, fallback) => {
      try {
        return (await apiClient.request({ url: "/auth/recovery", ...options })).data;
      } catch (error) {
        throw new Error(await errorDetail(error, t(fallback)));
      }
    },
    [t]
  );
  const load = useCallback(() => request({ method: "GET" }, "errors.load"), [request]);
  const { data, error, busy, reload, run } = useResource(load);
  if (error) return <Failure message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  if (code)
    return (
      <Alert
        theme="warning"
        layout="vertical"
        title={t("auth.recoverySaveCode")}
        message={
          <Text as="code" variant="code-2" wordBreak="break-all">
            {code}
          </Text>
        }
        actions={
          <Flex gap="spacing-2" wrap="wrap">
            <Button size={size} view="action" onClick={() => copy(code)}>
              {t("common.actions.copy")}
            </Button>
            <Button size={size} view="flat" onClick={() => setCode("")}>
              {t("auth.recoverySaved")}
            </Button>
          </Flex>
        }
      />
    );
  const change = (method, message) =>
    run(async () => {
      const result = await request({ method, data: { current_password: password } }, "errors.save");
      setPassword("");
      setCode(result?.recovery_code ?? "");
    }, message);
  return (
    <Flex
      as="form"
      direction="column"
      gap="spacing-4"
      minWidth="0"
      onSubmit={(event) => {
        event.preventDefault();
        if (password && !busy) change("POST");
      }}
    >
      <Text>{t(data.configured ? "auth.recoveryConfigured" : "auth.recoveryMissing")}</Text>
      <PasswordField
        label={t("auth.currentPassword")}
        size={size}
        value={password}
        onUpdate={setPassword}
        disabled={busy}
        autoComplete="current-password"
      />
      <Flex gap="spacing-2" wrap="wrap">
        <Button size={size} type="submit" disabled={busy || !password}>
          {t(data.configured ? "auth.recoveryReplace" : "auth.recoveryCreate")}
        </Button>
        {data.configured && (
          <Button
            size={size}
            view="flat-danger"
            disabled={busy || !password}
            onClick={() => change("DELETE", t("auth.recoveryRevoked"))}
          >
            {t("auth.recoveryRevoke")}
          </Button>
        )}
      </Flex>
    </Flex>
  );
};

const SecuritySettings = () => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  return (
    <>
      <Section title={t("auth.changePassword")}>
        <MasterPasswordForm
          onChanged={() => notify(t("auth.passwordChanged"), { theme: "success" })}
        />
      </Section>
      <Section title={t("auth.recoveryTitle")} description={t("auth.recoveryDescription")}>
        <RecoveryCode />
      </Section>
    </>
  );
};

export default SecuritySettings;
