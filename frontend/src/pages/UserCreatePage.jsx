import { useContext, useState } from "react";
import { Alert, Button, Flex, RadioGroup, Text, TextInput } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import Page from "../components/layout/Page";
import PasswordField from "../components/PasswordField";
import { useNotify } from "../hooks/useNotify";
import useShell from "../hooks/useShell";
import { WorkspaceContext } from "../hooks/WorkspaceContext";

const ROLES = ["member", "admin", "service"];

const UserCreatePage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useNotify();
  const { size } = useShell();
  const workspace = useContext(WorkspaceContext);
  const create = useStoreActions((actions) => actions.nedraModels.users.create);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("member");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const service = role === "service";

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !username.trim() || !password) return;
    setBusy(true);
    setError("");
    try {
      const user = await create({
        username: username.trim(),
        role,
        [service ? "current_password" : "temporary_password"]: password,
      });
      if (user.service_token)
        workspace.current.serviceToken = { userId: user.id, token: user.service_token };
      notify(t("users.messages.created"), { theme: "success" });
      navigate(`/users/${user.id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  };

  return (
    <Page title={t("users.new")} onBack={() => navigate("/users")} backLabel={t("places.users")}>
      <Flex as="form" direction="column" gap="spacing-5" minWidth="0" onSubmit={submit}>
        <Flex as="label" direction="column" gap="spacing-1" minWidth="0">
          <Text>{t("common.fields.username")}</Text>
          <TextInput
            size={size}
            value={username}
            onUpdate={setUsername}
            autoFocus
            autoComplete="off"
            controlProps={{ spellCheck: false, autoCapitalize: "none", autoCorrect: "off" }}
          />
        </Flex>
        <Flex direction="column" gap="spacing-1" minWidth="0">
          <Text>{t("users.role")}</Text>
          <RadioGroup
            size="l"
            direction="vertical"
            name="user-role"
            aria-label={t("users.role")}
            value={role}
            onUpdate={(next) => {
              setRole(next);
              setPassword("");
            }}
            options={ROLES.map((value) => ({ value, content: t(`users.roles.${value}`) }))}
          />
          <Text color="secondary">{t(`users.roleHelp.${role}`)}</Text>
        </Flex>
        <PasswordField
          key={service ? "current" : "temporary"}
          label={t(service ? "auth.currentPassword" : "users.temporaryPassword")}
          size={size}
          value={password}
          onUpdate={setPassword}
          onGenerate={service ? undefined : setPassword}
          autoComplete={service ? "current-password" : "new-password"}
          note={t(service ? "users.serviceConfirm" : "users.temporaryPasswordHelp")}
        />
        {error && (
          <div role="alert">
            <Alert theme="danger" message={error} />
          </div>
        )}
        <Flex>
          <Button
            size={size}
            view="action"
            type="submit"
            loading={busy}
            disabled={!username.trim() || !password}
          >
            {t("common.actions.create")}
          </Button>
        </Flex>
      </Flex>
    </Page>
  );
};

export default UserCreatePage;
