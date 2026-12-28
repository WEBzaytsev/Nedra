import { Tab, TabList, TabProvider } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams } from "react-router-dom";

import Page from "../components/layout/Page";
import AppearanceSettings from "../components/settings/AppearanceSettings";
import ConnectionsSettings from "../components/settings/ConnectionsSettings";
import DataSettings from "../components/settings/DataSettings";
import ExtensionSettings from "../components/settings/ExtensionSettings";
import LockSettings from "../components/settings/LockSettings";
import SecuritySettings from "../components/settings/SecuritySettings";
import UpdatesSettings from "../components/settings/UpdatesSettings";
import { IS_DESKTOP } from "../platform";
import { getCurrentUser } from "../utils";

const SECTIONS = {
  security: SecuritySettings,
  connections: ConnectionsSettings,
  data: DataSettings,
  appearance: AppearanceSettings,
  lock: LockSettings,
  extension: ExtensionSettings,
  updates: UpdatesSettings,
};

const available = (section) =>
  (section !== "lock" || getCurrentUser()?.role === "admin") &&
  (section !== "extension" || IS_DESKTOP);

const SettingsPage = () => {
  const { t } = useTranslation();
  const { section } = useParams();
  const Content = SECTIONS[section];
  if (!Content || !available(section)) return <Navigate to="/settings/security" replace />;
  return (
    <Page title={t("places.settings")}>
      <TabProvider value={section}>
        <TabList size="l" contentOverflow="wrap">
          {Object.keys(SECTIONS)
            .filter(available)
            .map((key) => (
              <Tab key={key} value={key} component={Link} to={`/settings/${key}`}>
                {t(`settings.sections.${key}`)}
              </Tab>
            ))}
        </TabList>
      </TabProvider>
      <Content />
    </Page>
  );
};

export default SettingsPage;
