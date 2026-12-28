import { useEffect } from "react";
import { Button, Flex, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";
import { IS_DESKTOP, openExternal } from "../../platform";
import { Failure, Loading } from "../layout/State";
import DesktopInstall from "./DesktopInstall";

const version = (value) => `v${String(value ?? "").replace(/^v/i, "")}`;

const UpdatesSettings = () => {
  const { t } = useTranslation();
  const { size } = useShell();
  const {
    current,
    latest,
    notes,
    canInstall,
    releaseUrl,
    updateAvailable,
    checked,
    checking,
    error,
  } = useStoreState((state) => state.nedraModels.updates);
  const checkForUpdates = useStoreActions((actions) => actions.nedraModels.updates.checkForUpdates);
  useEffect(() => {
    checkForUpdates({ manual: true });
  }, [checkForUpdates]);

  return (
    <Flex direction="column" gap="spacing-4" minWidth="0">
      {current && <Text>{t("updateDialog.installedVersion", { version: version(current) })}</Text>}
      {error ? (
        <Failure
          message={t("updateDialog.checkFailed")}
          onRetry={() => checkForUpdates({ manual: true })}
        />
      ) : checking || !checked ? (
        <Loading />
      ) : updateAvailable ? (
        <>
          <Text>{t("updateDialog.available", { version: version(latest) })}</Text>
          {notes && (
            <Text color="secondary" whiteSpace="break-spaces" wordBreak="break-word">
              {notes}
            </Text>
          )}
          {IS_DESKTOP ? (
            <DesktopInstall canInstall={canInstall} />
          ) : (
            <Text color="secondary">{t("updateDialog.adminUpdates")}</Text>
          )}
          {releaseUrl && (
            <Flex>
              <Button
                size={size}
                view="outlined"
                {...(IS_DESKTOP
                  ? { onClick: () => openExternal(releaseUrl) }
                  : {
                      component: "a",
                      href: releaseUrl,
                      target: "_blank",
                      rel: "noopener noreferrer",
                    })}
              >
                {t("updateDialog.releaseNotes")}
              </Button>
            </Flex>
          )}
        </>
      ) : (
        <Text color="secondary">{t("updateDialog.upToDate")}</Text>
      )}
    </Flex>
  );
};

export default UpdatesSettings;
