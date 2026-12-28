import { useState } from "react";
import { Alert, Button, Flex, Progress, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import apiClient from "../../api/client";
import useShell from "../../hooks/useShell";
import { errorDetail } from "../../lib/http";
import { getMasterPasswordStrength } from "../../lib/passwordStrength";
import { setCurrentUser, setSessionToken } from "../../utils";
import PasswordField from "../PasswordField";

const MasterPasswordForm = ({ onChanged }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const strength = getMasterPasswordStrength(next);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (next !== confirm) {
      setError(t("auth.validation.passwordsDoNotMatch"));
      return;
    }
    if (!strength || strength.value < 70) {
      setError(t("auth.validation.passwordChangeWeak"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data } = await apiClient.put("/auth/password", {
        current_password: current,
        new_password: next,
      });
      if (!data.session_token || !data.user) throw new Error(t("auth.passwordChangeNoSession"));
      setSessionToken(data.session_token);
      setCurrentUser(data.user);
      setCurrent("");
      setNext("");
      setConfirm("");
      onChanged(data.user);
    } catch (err) {
      setError(await errorDetail(err, err.message || t("errors.changePassword")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Flex as="form" direction="column" gap="spacing-4" minWidth="0" onSubmit={submit}>
      <PasswordField
        label={t("auth.currentPassword")}
        size={size}
        value={current}
        onUpdate={setCurrent}
        disabled={busy}
        autoComplete="current-password"
      />
      <Flex direction="column" gap="spacing-2" minWidth="0">
        <PasswordField
          label={t("auth.newPassword")}
          size={size}
          value={next}
          onUpdate={setNext}
          onGenerate={setNext}
          disabled={busy}
          autoComplete="new-password"
        />
        {strength && (
          <Flex direction="column" gap="spacing-1" role="status">
            <Progress size="xs" theme={strength.theme} value={strength.value} />
            <Text variant="caption-2" color="secondary">
              {t(strength.labelKey)}
            </Text>
          </Flex>
        )}
      </Flex>
      <PasswordField
        label={t("auth.confirmNewPassword")}
        size={size}
        value={confirm}
        onUpdate={setConfirm}
        disabled={busy}
        autoComplete="new-password"
      />
      {error && (
        <div role="alert">
          <Alert theme="danger" message={error} />
        </div>
      )}
      <Flex>
        <Button
          size={size}
          type="submit"
          view="action"
          loading={busy}
          disabled={!current || !next || !confirm}
        >
          {t("auth.changePassword")}
        </Button>
      </Flex>
    </Flex>
  );
};

export default MasterPasswordForm;
