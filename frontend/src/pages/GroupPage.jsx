import { useCallback, useState } from "react";
import { TrashBin } from "@gravity-ui/icons";
import { Button, Flex, Icon, PlaceholderContainer, Select, Text } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import AuditLog from "../components/access/AuditLog";
import ConfirmDialog from "../components/ConfirmDialog";
import Page, { Section } from "../components/layout/Page";
import { Failure, Loading } from "../components/layout/State";
import RenameForm from "../components/RenameForm";
import { useNotify } from "../hooks/useNotify";
import useResource from "../hooks/useResource";
import useShell from "../hooks/useShell";

const GroupPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const { notify } = useNotify();
  const { size } = useShell();
  const {
    getGroups,
    renameGroup,
    deleteGroup,
    groupMembers,
    addGroupMember,
    removeGroupMember,
    groupAudit,
  } = useStoreActions((actions) => actions.nedraModels.access);
  const getUsers = useStoreActions((actions) => actions.nedraModels.users.get);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const load = useCallback(async () => {
    const group = (await getGroups()).find((item) => String(item.id) === id);
    if (!group) return { group };
    const [members, audit, users] = await Promise.all([
      groupMembers(group.id),
      groupAudit(group.id),
      getUsers(),
    ]);
    return { group, members, audit, users };
  }, [id, getGroups, groupMembers, groupAudit, getUsers]);
  const { data, error, busy, reload, run } = useResource(load);
  const { group, members, audit, users } = data ?? {};
  const available = users?.filter(
    (user) => user.active && !members.some((member) => member.user_id === user.id)
  );

  return (
    <Page
      title={group?.name ?? t("groups.group")}
      onBack={() => navigate("/groups")}
      backLabel={t("groups.title")}
    >
      {error && <Failure message={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && !group && (
        <PlaceholderContainer size="s" direction="column" title={t("groups.missing")} />
      )}
      {group && (
        <>
          <Section title={t("common.fields.name")}>
            <RenameForm
              key={group.name}
              label={t("groups.name")}
              value={group.name}
              busy={busy}
              onSave={(name) =>
                run(() => renameGroup({ groupId: group.id, name }), t("groups.renamed"))
              }
            />
          </Section>
          <Section title={t("groups.members")}>
            {members.length === 0 ? (
              <Text color="secondary">{t("groups.noMembers")}</Text>
            ) : (
              <Flex role="list" direction="column" gap="spacing-1">
                {members.map((member) => (
                  <Flex
                    key={member.user_id}
                    role="listitem"
                    alignItems="center"
                    justifyContent="space-between"
                    gap="spacing-2"
                    minWidth="0"
                  >
                    <Text wordBreak="break-word">{member.username}</Text>
                    <Button
                      size={size}
                      view="flat-danger"
                      disabled={busy}
                      title={t("common.actions.remove")}
                      aria-label={`${t("common.actions.remove")}: ${member.username}`}
                      onClick={() =>
                        run(
                          () => removeGroupMember({ groupId: group.id, userId: member.user_id }),
                          t("groups.memberRemoved")
                        )
                      }
                    >
                      <Icon data={TrashBin} />
                    </Button>
                  </Flex>
                ))}
              </Flex>
            )}
            {available.length > 0 && (
              <Select
                size={size}
                width="max"
                filterable={available.length > 8}
                aria-label={t("groups.addMember")}
                placeholder={t("groups.addMember")}
                value={[]}
                disabled={busy}
                options={available.map((user) => ({
                  value: String(user.id),
                  content: user.username,
                }))}
                onUpdate={([userId]) =>
                  userId &&
                  run(
                    () => addGroupMember({ groupId: group.id, userId: Number(userId) }),
                    t("groups.memberAdded")
                  )
                }
              />
            )}
          </Section>
          <Section title={t("folderAccess.audit")}>
            <AuditLog events={audit} />
          </Section>
          <Flex>
            <Button
              size={size}
              view="outlined-danger"
              disabled={busy}
              onClick={() => setDeleting(true)}
            >
              {t("groups.delete")}
            </Button>
          </Flex>
          <ConfirmDialog
            open={deleting}
            title={t("groups.delete")}
            confirmText={t("common.actions.delete")}
            confirmColor="error"
            error={deleteError}
            onClose={() => {
              setDeleting(false);
              setDeleteError("");
            }}
            onConfirm={async () => {
              try {
                await deleteGroup(group.id);
                notify(t("groups.deleted"), { theme: "success" });
                navigate("/groups", { replace: true });
              } catch (requestError) {
                setDeleteError(requestError.message);
              }
            }}
          >
            {t("groups.deleteConfirm", { name: group.name })}
          </ConfirmDialog>
        </>
      )}
    </Page>
  );
};

export default GroupPage;
