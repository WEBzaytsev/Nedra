import { useCallback } from "react";
import { Flex } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";

import useResource from "../../hooks/useResource";
import AccessList from "../access/AccessList";
import { Failure, Loading } from "../layout/State";
import { AccessSummary } from "./EntrySide";

// Choices are kept in the form and applied right after the entry is created.
const NewEntryAccess = ({ folderId, shares, onChange, busy }) => {
  const { t } = useTranslation();
  const shareTargets = useStoreActions((actions) => actions.nedraModels.users.shareTargets);
  const {
    data: users,
    error,
    reload,
  } = useResource(useCallback(() => shareTargets(), [shareTargets]));
  const save = (userId, permission, expiresAt) => {
    const share = {
      userId,
      username: users.find((user) => user.id === userId).username,
      permission,
      expiresAt,
    };
    const known = shares.some((item) => item.userId === userId);
    onChange(
      known ? shares.map((item) => (item.userId === userId ? share : item)) : [...shares, share]
    );
    return true;
  };
  return (
    <Flex direction="column" gap="spacing-4" minWidth="0">
      {error && <Failure message={error} onRetry={reload} />}
      {!users && !error && <Loading />}
      {users && (
        <AccessList
          instant
          items={shares.map((share) => ({
            key: share.userId,
            name: share.username,
            permission: share.permission,
            expiresAt: share.expiresAt,
          }))}
          targets={users
            .filter((user) => !shares.some((share) => share.userId === user.id))
            .map((user) => ({ value: String(user.id), content: user.username }))}
          targetLabel={t("access.addUser")}
          emptyText={users.length ? null : t("access.noUsers")}
          busy={busy}
          onSave={(item, permission, expiresAt) => save(item.key, permission, expiresAt)}
          onRevoke={(item) => onChange(shares.filter((share) => share.userId !== item.key))}
          onAdd={(value, permission, expiresAt) => save(Number(value), permission, expiresAt)}
        />
      )}
      {folderId && <AccessSummary key={folderId} folderId={folderId} />}
    </Flex>
  );
};

export default NewEntryAccess;
