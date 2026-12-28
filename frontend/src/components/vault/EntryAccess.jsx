import { useCallback } from "react";
import { Flex, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import AppLink from "../AppLink";
import useResource from "../../hooks/useResource";
import AccessList from "../access/AccessList";
import { Failure, Loading } from "../layout/State";

const EntryAccess = ({ entry }) => {
  const { t } = useTranslation();
  const { listShares, setShare, revokeShare } = useStoreActions(
    (actions) => actions.nedraModels.passwords
  );
  const shareTargets = useStoreActions((actions) => actions.nedraModels.users.shareTargets);
  const folder = useStoreState((state) =>
    state.nedraModels.access.folders.find((item) => item.id === entry.folder_id)
  );
  const load = useCallback(
    () => Promise.all([listShares(entry.id), shareTargets()]),
    [entry.id, listShares, shareTargets]
  );
  const { data, error, busy, reload, run } = useResource(load);
  if (error) return <Failure message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const [shares, users] = data;
  const save = (userId, permission, expiresAt) =>
    run(
      () => setShare({ entryId: entry.id, userId, permission, expiresAt }),
      t("folderAccess.saved")
    );
  return (
    <Flex direction="column" gap="spacing-5" minWidth="0">
      {folder?.can_manage && (
        <Text wordBreak="break-word">
          {t("access.viaFolder")}{" "}
          <AppLink to={`/folders/${folder.id}/settings`}>{folder.name}</AppLink>
        </Text>
      )}
      <AccessList
        items={shares.map((share) => ({
          key: share.user_id,
          name: share.username,
          permission: share.permission,
          expiresAt: share.expires_at,
          expired: share.expired,
        }))}
        targets={users
          .filter((user) => !shares.some((share) => share.user_id === user.id))
          .map((user) => ({ value: String(user.id), content: user.username }))}
        targetLabel={t("access.chooseUser")}
        emptyText={t(users.length ? "access.entryEmpty" : "access.noUsers")}
        busy={busy}
        onSave={(item, permission, expiresAt) => save(item.key, permission, expiresAt)}
        onRevoke={(item) =>
          run(() => revokeShare({ entryId: entry.id, userId: item.key }), t("access.revoked"))
        }
        onAdd={(value, permission, expiresAt) => save(Number(value), permission, expiresAt)}
      />
    </Flex>
  );
};

export default EntryAccess;
