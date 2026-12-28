import { Tab, TabList, TabProvider } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const PeopleTabs = ({ value }) => {
  const { t } = useTranslation();
  return (
    <TabProvider value={value}>
      <TabList size="l">
        <Tab value="users" component={Link} to="/users">
          {t("users.title")}
        </Tab>
        <Tab value="groups" component={Link} to="/groups">
          {t("groups.title")}
        </Tab>
      </TabList>
    </TabProvider>
  );
};

export default PeopleTabs;
