import { useCallback, useContext, useState } from "react";
import { Alert, Button, Flex, PlaceholderContainer, Select, Switch, Text } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import AccessList from "../components/access/AccessList";
import ConfirmDialog from "../components/ConfirmDialog";
import Page, { Section } from "../components/layout/Page";
import { Failure, Loading } from "../components/layout/State";
import PasswordField from "../components/PasswordField";
import useClipboard from "../hooks/useClipboard";
import { useNotify } from "../hooks/useNotify";
import useResource from "../hooks/useResource";
import useShell from "../hooks/useShell";
import { WorkspaceContext } from "../hooks/WorkspaceContext";
import { getCurrentUser } from "../utils";

const SERVICE_OPERATIONS = ["list", "get", "create", "update", "delete", "relinquish"];

const ServiceToken = ({ token, onClose }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const copy = useClipboard();
  return (
    <Alert
      theme="warning"
      layout="vertical"
      title={t("users.serviceTokenOnce")}
      message={
        <Text as="code" variant="code-1" wordBreak="break-all">
          {token}
        </Text>
      }
      actions={
        <Flex gap="spacing-2" wrap="wrap">
          <Button size={size} view="action" onClick={() => copy(token)}>
            {t("users.copyToken")}
          </Button>
          <Button size={size} view="flat" onClick={onClose}>
            {t("users.tokenSaved")}
          </Button>
        </Flex>
      }
    />
  );
};

const FolderAccess = ({ user }) => {
  const { t } = useTranslation();
  const { userFolderAccess, setFolderGrant, revokeFolderGrant } = useStoreActions(
    (actions) => actions.nedraModels.access
  );
  const load = useCallback(() => userFolderAccess(user.id), [user.id, userFolderAccess]);
  const { data, error, busy, reload, run } = useResource(load);
  if (error) return <Failure message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const inherited = (item) =>
    item.sources
      .filter((source) => source.source === "group" && !source.expired)
      .map((source) =>
        t("folderAccess.source", {
          source: t("folderAccess.sources.group"),
          name: source.name ?? "",
          permission: t(`folderAccess.permissions.${source.permission}`),
        })
      )
      .join(", ");
  const save = (folderId, permission, expiresAt) =>
    run(
      () =>
        setFolderGrant({
          folderId,
          targetType: "user",
          targetId: user.id,
          permission,
          expiresAt,
        }),
      t("folderAccess.saved")
    );
  const foreign = data.filter((item) => item.folder.owner_id !== user.id);
  const viaGroup = foreign.filter((item) => !item.direct_permission && inherited(item));
  return (
    <Flex direction="column" gap="spacing-4" minWidth="0">
      {viaGroup.map((item) => (
        <Text key={item.folder.id} wordBreak="break-word">
          {item.folder.name}: {inherited(item)}
        </Text>
      ))}
      <AccessList
        items={foreign
          .filter((item) => item.direct_permission)
          .map((item) => ({
            key: item.folder.id,
            name: item.folder.name,
            hint: inherited(item) || undefined,
            permission: item.direct_permission,
            expiresAt: item.direct_expires_at,
            expired: item.sources.some((source) => source.source === "folder" && source.expired),
          }))}
        targets={foreign
          .filter((item) => !item.direct_permission && item.folder.can_manage)
          .map((item) => ({ value: String(item.folder.id), content: item.folder.name }))}
        targetLabel={t("access.chooseFolder")}
        emptyText={t("access.userEmpty")}
        busy={busy}
        onSave={(item, permission, expiresAt) => save(item.key, permission, expiresAt)}
        onRevoke={(item) =>
          run(
            () => revokeFolderGrant({ folderId: item.key, targetType: "user", targetId: user.id }),
            t("access.revoked")
          )
        }
        onAdd={(value, permission, expiresAt) => save(Number(value), permission, expiresAt)}
      />
    </Flex>
  );
};

const PasswordReset = ({ user, run, busy }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const resetPassword = useStoreActions((actions) => actions.nedraModels.users.resetPassword);
  const [temporary, setTemporary] = useState("");
  const [current, setCurrent] = useState("");
  return (
    <Flex
      as="form"
      direction="column"
      gap="spacing-4"
      minWidth="0"
      onSubmit={async (event) => {
        event.preventDefault();
        const done = await run(
          () =>
            resetPassword({
              userId: user.id,
              temporaryPassword: temporary,
              currentPassword: current,
            }),
          t("users.messages.passwordReset")
        );
        if (done) {
          setTemporary("");
          setCurrent("");
        }
      }}
    >
      <PasswordField
        label={t("users.temporaryPassword")}
        size={size}
        value={temporary}
        onUpdate={setTemporary}
        onGenerate={setTemporary}
        disabled={busy}
        autoComplete="new-password"
      />
      <PasswordField
        label={t("auth.currentPassword")}
        size={size}
        value={current}
        onUpdate={setCurrent}
        disabled={busy}
        autoComplete="current-password"
      />
      <Flex>
        <Button size={size} type="submit" disabled={busy || !temporary || !current}>
          {t("users.resetPassword")}
        </Button>
      </Flex>
    </Flex>
  );
};

const ServiceAccess = ({ user, run, busy, onToken }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const { rotateServiceToken, updateServiceOperations } = useStoreActions(
    (actions) => actions.nedraModels.users
  );
  const stored = user.service_operations ?? [];
  const [operations, setOperations] = useState(stored);
  const [password, setPassword] = useState("");
  const changed =
    operations.length !== stored.length || operations.some((item) => !stored.includes(item));
  return (
    <Flex direction="column" gap="spacing-4" minWidth="0">
      {SERVICE_OPERATIONS.map((operation) => (
        <Switch
          key={operation}
          size="m"
          checked={operations.includes(operation)}
          disabled={busy}
          onUpdate={(enabled) =>
            setOperations(
              enabled ? [...operations, operation] : operations.filter((item) => item !== operation)
            )
          }
        >
          {t(`users.serviceOperations.${operation}`)}
        </Switch>
      ))}
      <PasswordField
        label={t("auth.currentPassword")}
        size={size}
        value={password}
        onUpdate={setPassword}
        disabled={busy}
        autoComplete="current-password"
        note={t("users.serviceConfirm")}
      />
      <Flex gap="spacing-2" wrap="wrap">
        <Button
          size={size}
          view="action"
          disabled={busy || !password || !changed}
          onClick={async () => {
            if (
              await run(
                () =>
                  updateServiceOperations({
                    userId: user.id,
                    operations,
                    currentPassword: password,
                  }),
                t("users.messages.serviceOperationsUpdated")
              )
            )
              setPassword("");
          }}
        >
          {t("common.actions.save")}
        </Button>
        <Button
          size={size}
          view="outlined"
          disabled={busy || !password}
          onClick={() =>
            run(async () => {
              onToken(await rotateServiceToken({ userId: user.id, currentPassword: password }));
              setPassword("");
            }, t("users.messages.tokenRotated"))
          }
        >
          {t("users.rotateToken")}
        </Button>
      </Flex>
    </Flex>
  );
};

const UserPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const { notify } = useNotify();
  const { size } = useShell();
  const workspace = useContext(WorkspaceContext);
  const { get, update, revokeSessions, remove } = useStoreActions(
    (actions) => actions.nedraModels.users
  );
  const { data: users, error, busy, reload, run } = useResource(useCallback(() => get(), [get]));
  const [token, setToken] = useState(() =>
    String(workspace.current.serviceToken?.userId) === id
      ? workspace.current.serviceToken.token
      : ""
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const user = users?.find((item) => String(item.id) === id);
  const isCurrent = user?.id === getCurrentUser()?.id;
  const service = user?.role === "service";

  return (
    <Page
      title={user?.username ?? t("users.user")}
      onBack={() => navigate("/users")}
      backLabel={t("places.users")}
    >
      {error && <Failure message={error} onRetry={reload} />}
      {!users && !error && <Loading />}
      {users && !user && (
        <PlaceholderContainer size="s" direction="column" title={t("users.missing")} />
      )}
      {token && (
        <ServiceToken
          token={token}
          onClose={() => {
            workspace.current.serviceToken = null;
            setToken("");
          }}
        />
      )}
      {user && (
        <>
          <Flex direction="column" gap="spacing-4" minWidth="0">
            {isCurrent && <Text color="secondary">{t("users.thisIsYou")}</Text>}
            {!service && (
              <Flex alignItems="center" gap="spacing-3" wrap="wrap">
                <Text>{t("users.role")}</Text>
                <Select
                  size={size}
                  width={220}
                  aria-label={t("users.role")}
                  value={[user.role]}
                  disabled={busy || isCurrent}
                  options={["member", "admin"].map((value) => ({
                    value,
                    content: t(`users.roles.${value}`),
                  }))}
                  onUpdate={([role]) =>
                    role &&
                    role !== user.role &&
                    run(() => update({ userId: user.id, role }), t("users.messages.roleUpdated"))
                  }
                />
              </Flex>
            )}
            <Switch
              size="m"
              checked={user.active}
              disabled={busy || isCurrent}
              onUpdate={(active) =>
                run(() => update({ userId: user.id, active }), t("users.messages.statusUpdated"))
              }
            >
              {t("users.canSignIn")}
            </Switch>
          </Flex>
          {service && (
            <Section
              title={t("users.serviceAccess")}
              description={t("users.serviceOperationsDescription")}
            >
              <ServiceAccess
                key={(user.service_operations ?? []).join()}
                user={user}
                run={run}
                busy={busy}
                onToken={setToken}
              />
            </Section>
          )}
          <Section title={t("access.folders")}>
            <FolderAccess user={user} />
          </Section>
          {!service && !isCurrent && (
            <Section
              title={t("users.resetPassword")}
              description={t("users.resetPasswordDescription")}
            >
              <PasswordReset user={user} run={run} busy={busy} />
            </Section>
          )}
          {!isCurrent && (
            <Section title={t("users.sessionsAndRemoval")}>
              <Flex gap="spacing-2" wrap="wrap">
                <Button
                  size={size}
                  view="outlined"
                  disabled={busy}
                  onClick={() =>
                    run(() => revokeSessions(user.id), t("users.messages.sessionsRevoked"))
                  }
                >
                  {t("users.revokeSessions")}
                </Button>
                <Button
                  size={size}
                  view="outlined-danger"
                  disabled={busy}
                  onClick={() => setDeleting(true)}
                >
                  {t("users.delete")}
                </Button>
              </Flex>
            </Section>
          )}
          <ConfirmDialog
            open={deleting}
            title={t("users.delete")}
            confirmText={t("common.actions.delete")}
            confirmColor="error"
            error={deleteError}
            onClose={() => {
              setDeleting(false);
              setDeleteError("");
            }}
            onConfirm={async () => {
              try {
                await remove(user.id);
                notify(t("users.messages.deleted"), { theme: "success" });
                navigate("/users", { replace: true });
              } catch (requestError) {
                setDeleteError(requestError.message);
              }
            }}
          >
            {t("users.deleteConfirm", { username: user.username })}
          </ConfirmDialog>
        </>
      )}
    </Page>
  );
};

export default UserPage;
