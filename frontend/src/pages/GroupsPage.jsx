import { useCallback, useState } from "react";
import { Button, Flex, Text, TextInput } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import PeopleTabs from "../components/access/PeopleTabs";
import LinkList from "../components/layout/LinkList";
import Page from "../components/layout/Page";
import { Failure, Loading } from "../components/layout/State";
import useResource from "../hooks/useResource";
import useShell from "../hooks/useShell";

const GroupsPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { size } = useShell();
  const { getGroups, createGroup } = useStoreActions((actions) => actions.nedraModels.access);
  const {
    data: groups,
    error,
    busy,
    reload,
    run,
  } = useResource(useCallback(() => getGroups(), [getGroups]));
  const [name, setName] = useState("");
  return (
    <Page title={t("places.users")}>
      <PeopleTabs value="groups" />
      <Text color="secondary">{t("groups.description")}</Text>
      <Flex
        as="form"
        gap="spacing-2"
        minWidth="0"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && !busy)
            run(async () => {
              const group = await createGroup(name.trim());
              navigate(`/groups/${group.id}`);
            }, t("groups.created"));
        }}
      >
        <TextInput
          size={size}
          value={name}
          onUpdate={setName}
          disabled={busy}
          placeholder={t("groups.newName")}
          controlProps={{ "aria-label": t("groups.newName"), maxLength: 255 }}
        />
        <Button size={size} view="action" type="submit" disabled={busy || !name.trim()}>
          {t("common.actions.create")}
        </Button>
      </Flex>
      {error && <Failure message={error} onRetry={reload} />}
      {!groups && !error && <Loading />}
      {groups && (
        <LinkList
          label={t("groups.title")}
          items={groups.map((group) => ({
            to: `/groups/${group.id}`,
            title: group.name,
            description: t("groups.memberCount", { count: group.member_count }),
          }))}
        />
      )}
    </Page>
  );
};

export default GroupsPage;
