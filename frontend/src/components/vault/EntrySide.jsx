import { useCallback, useEffect, useRef } from "react";
import { Xmark } from "@gravity-ui/icons";
import { Box, Button, Card, Flex, Icon, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import useResource from "../../hooks/useResource";
import useShell from "../../hooks/useShell";
import { Failure, Loading } from "../layout/State";

// Sign-in data on the left, where the entry lives and who sees it on the right.
// The side block goes below when the pane is too narrow for both.
export const EntryColumns = ({ side, children }) => (
  <Flex gap="spacing-6" wrap="wrap" alignItems="flex-start" minWidth="0">
    <Flex direction="column" gap="spacing-5" minWidth="0" style={{ flex: "3 1 380px" }}>
      {children}
    </Flex>
    <Box minWidth="0" style={{ flex: "1 1 260px" }}>
      <Card view="filled">
        <Flex direction="column" gap="spacing-5" minWidth="0" padding="spacing-4">
          {side}
        </Flex>
      </Card>
    </Box>
  </Flex>
);

export const SideTask = ({ title, onClose, children }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const heading = useRef(null);
  useEffect(() => heading.current.focus({ preventScroll: true }), []);
  return (
    <Flex as="section" direction="column" gap="spacing-4" minWidth="0" aria-label={title}>
      <Flex alignItems="center" justifyContent="space-between" gap="spacing-2">
        <Box as="h3" margin="0" ref={heading} tabIndex={-1} style={{ outline: 0 }}>
          <Text variant="subheader-2">{title}</Text>
        </Box>
        <Button
          size={size}
          view="flat-secondary"
          aria-label={`${t("common.actions.close")}: ${title}`}
          onClick={onClose}
        >
          <Icon data={Xmark} />
        </Button>
      </Flex>
      {children}
    </Flex>
  );
};

const Person = ({ name, permission }) => {
  const { t } = useTranslation();
  return (
    <Flex role="listitem" justifyContent="space-between" gap="spacing-3" minWidth="0">
      <Text wordBreak="break-word">{name}</Text>
      <Text color="secondary" style={{ textAlign: "end" }}>
        {t(`folderAccess.permissions.${permission}`)}
      </Text>
    </Flex>
  );
};

// Everyone who gets the entry through its folder, and for a saved entry also directly.
export const AccessSummary = ({ entryId, folderId }) => {
  const { t } = useTranslation();
  const listShares = useStoreActions((actions) => actions.nedraModels.passwords.listShares);
  const folderGrants = useStoreActions((actions) => actions.nedraModels.access.folderGrants);
  const folder = useStoreState((state) =>
    state.nedraModels.access.folders.find((item) => item.id === folderId)
  );
  const managed = folder?.can_manage ? folder.id : null;
  const load = useCallback(
    () =>
      Promise.all([entryId ? listShares(entryId) : [], managed ? folderGrants(managed) : []]).then(
        (lists) => lists.map((list) => list.filter((item) => !item.expired))
      ),
    [entryId, managed, listShares, folderGrants]
  );
  const { data, error, reload } = useResource(load);
  if (error) return <Failure message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const [shares, grants] = data;
  return (
    <Flex direction="column" gap="spacing-3" minWidth="0">
      {shares.length > 0 && (
        <Flex role="list" direction="column" gap="spacing-2" minWidth="0">
          {shares.map((share) => (
            <Person key={share.user_id} name={share.username} permission={share.permission} />
          ))}
        </Flex>
      )}
      {grants.length > 0 && (
        <Flex direction="column" gap="spacing-2" minWidth="0">
          <Text color="secondary" wordBreak="break-word">
            {t("access.throughFolder", { name: folder.name })}
          </Text>
          <Flex role="list" direction="column" gap="spacing-2" minWidth="0">
            {grants.map((grant) => (
              <Person
                key={`${grant.target_type}-${grant.target_id}`}
                name={
                  grant.target_type === "group"
                    ? t("access.groupOption", { name: grant.target_name })
                    : grant.target_name
                }
                permission={grant.permission}
              />
            ))}
          </Flex>
        </Flex>
      )}
      {folder && !managed && (
        <Text color="secondary" wordBreak="break-word">
          {t("access.folderOwnerDecides", { name: folder.name })}
        </Text>
      )}
      {!shares.length && !grants.length && (!folder || managed) && entryId && (
        <Text color="secondary">{t("access.onlyYou")}</Text>
      )}
    </Flex>
  );
};
