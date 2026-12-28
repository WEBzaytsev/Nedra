import { useCallback, useState } from "react";
import { Button, Flex, PlaceholderContainer, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import AppLink from "../components/AppLink";
import AccessList from "../components/access/AccessList";
import AuditLog from "../components/access/AuditLog";
import ConfirmDialog from "../components/ConfirmDialog";
import Page, { Section } from "../components/layout/Page";
import { Failure, Loading } from "../components/layout/State";
import RenameForm from "../components/RenameForm";
import { useNotify } from "../hooks/useNotify";
import useResource from "../hooks/useResource";
import useShell from "../hooks/useShell";

const FolderSettings = ({ folder }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useNotify();
  const { size } = useShell();
  const count = useStoreState(
    (state) =>
      state.nedraModels.passwords.passwords.filter((entry) => entry.folder_id === folder.id).length
  );
  const {
    folderGrants,
    folderAudit,
    getGroups,
    renameFolder,
    deleteFolder,
    setFolderGrant,
    revokeFolderGrant,
  } = useStoreActions((actions) => actions.nedraModels.access);
  const shareTargets = useStoreActions((actions) => actions.nedraModels.users.shareTargets);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const load = useCallback(
    () =>
      Promise.all([folderGrants(folder.id), folderAudit(folder.id), getGroups(), shareTargets()]),
    [folder.id, folderGrants, folderAudit, getGroups, shareTargets]
  );
  const { data, error, busy, reload, run } = useResource(load);
  const [grants, audit, groups, users] = data ?? [];
  const save = (targetType, targetId, permission, expiresAt) =>
    run(
      () => setFolderGrant({ folderId: folder.id, targetType, targetId, permission, expiresAt }),
      t("folderAccess.saved")
    );
  const granted = (type, id) =>
    grants.some((grant) => grant.target_type === type && grant.target_id === id);

  return (
    <Page
      title={t("folders.settingsTitle", { name: folder.name })}
      onBack={() => navigate(`/folders/${folder.id}`)}
      backLabel={t("folders.toEntries")}
    >
      <Section title={t("common.fields.name")}>
        <RenameForm
          key={folder.name}
          label={t("folders.name")}
          value={folder.name}
          busy={busy}
          onSave={(name) =>
            run(() => renameFolder({ folderId: folder.id, name }), t("folderAccess.folderRenamed"))
          }
        />
      </Section>
      <Section
        title={t("access.title")}
        description={t("access.folderOwner", { name: folder.owner_username })}
      >
        {error && <Failure message={error} onRetry={reload} />}
        {!data && !error && <Loading />}
        {data && (
          <AccessList
            items={grants.map((grant) => ({
              key: `${grant.target_type}-${grant.target_id}`,
              type: grant.target_type,
              id: grant.target_id,
              name: grant.target_name,
              hint: grant.target_type === "group" ? t("folderAccess.targetTypes.group") : undefined,
              permission: grant.permission,
              expiresAt: grant.expires_at,
              expired: grant.expired,
            }))}
            targets={[
              ...users
                .filter((user) => user.id !== folder.owner_id && !granted("user", user.id))
                .map((user) => ({ value: `user-${user.id}`, content: user.username })),
              ...groups
                .filter((group) => !granted("group", group.id))
                .map((group) => ({
                  value: `group-${group.id}`,
                  content: t("access.groupOption", { name: group.name }),
                })),
            ]}
            targetLabel={t("access.chooseTarget")}
            emptyText={t(users.length || groups.length ? "access.folderEmpty" : "access.noUsers")}
            busy={busy}
            onSave={(item, permission, expiresAt) =>
              save(item.type, item.id, permission, expiresAt)
            }
            onRevoke={(item) =>
              run(
                () =>
                  revokeFolderGrant({
                    folderId: folder.id,
                    targetType: item.type,
                    targetId: item.id,
                  }),
                t("access.revoked")
              )
            }
            onAdd={(value, permission, expiresAt) => {
              const [type, id] = value.split("-");
              return save(type, Number(id), permission, expiresAt);
            }}
          />
        )}
      </Section>
      {data && (
        <Section title={t("folderAccess.audit")}>
          <AuditLog events={audit} />
        </Section>
      )}
      <Section title={t("folders.delete")}>
        {count > 0 ? (
          <Text wordBreak="break-word">
            {t("folders.notEmpty", { count })}{" "}
            <AppLink to={`/folders/${folder.id}`}>{t("folders.openEntries")}</AppLink>
          </Text>
        ) : (
          <Flex>
            <Button size={size} view="outlined-danger" onClick={() => setDeleting(true)}>
              {t("folders.delete")}
            </Button>
          </Flex>
        )}
      </Section>
      <ConfirmDialog
        open={deleting}
        title={t("folders.delete")}
        confirmText={t("common.actions.delete")}
        confirmColor="error"
        error={deleteError}
        onClose={() => {
          setDeleting(false);
          setDeleteError("");
        }}
        onConfirm={async () => {
          try {
            await deleteFolder(folder.id);
            notify(t("folderAccess.folderDeleted"), { theme: "success" });
            navigate("/passwords", { replace: true });
          } catch (requestError) {
            setDeleteError(requestError.message);
          }
        }}
      >
        {t("folderAccess.deleteConfirm", { name: folder.name })}
      </ConfirmDialog>
    </Page>
  );
};

const FolderSettingsPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const { folders, foldersLoaded } = useStoreState((state) => state.nedraModels.access);
  const folder = folders.find((item) => String(item.id) === id);
  if (folder?.can_manage) return <FolderSettings key={folder.id} folder={folder} />;
  if (!foldersLoaded) return <Loading />;
  return (
    <Page
      title={t("folders.settings")}
      onBack={() => navigate("/passwords")}
      backLabel={t("folders.toAll")}
    >
      <PlaceholderContainer
        size="s"
        direction="column"
        title={t(folder ? "folders.cannotManage" : "folders.missing")}
      />
    </Page>
  );
};

export default FolderSettingsPage;
