import { useCallback } from "react";
import { Plus } from "@gravity-ui/icons";
import { Button, Icon, Label } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import PeopleTabs from "../components/access/PeopleTabs";
import LinkList from "../components/layout/LinkList";
import Page from "../components/layout/Page";
import { Failure, Loading } from "../components/layout/State";
import useResource from "../hooks/useResource";
import useShell from "../hooks/useShell";

const UsersPage = () => {
  const { t } = useTranslation();
  const { size } = useShell();
  const get = useStoreActions((actions) => actions.nedraModels.users.get);
  const { data: users, error, reload } = useResource(useCallback(() => get(), [get]));
  return (
    <Page
      title={t("places.users")}
      actions={
        <Button size={size} view="action" component={Link} to="/users/new">
          <Icon data={Plus} />
          {t("common.actions.add")}
        </Button>
      }
    >
      <PeopleTabs value="users" />
      {error && <Failure message={error} onRetry={reload} />}
      {!users && !error && <Loading />}
      {users && (
        <LinkList
          label={t("users.title")}
          items={users.map((user) => ({
            to: `/users/${user.id}`,
            title: user.username,
            description: [
              t(`users.roles.${user.role}`),
              user.must_change_password &&
                user.role !== "service" &&
                t("users.passwordChangeRequested"),
            ]
              .filter(Boolean)
              .join(" · "),
            end: !user.active && <Label theme="warning">{t("users.inactive")}</Label>,
          }))}
        />
      )}
    </Page>
  );
};

export default UsersPage;
