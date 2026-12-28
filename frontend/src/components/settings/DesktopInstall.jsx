import { useEffect, useState } from "react";
import { Alert, Button, Flex, Loader, Progress, Text } from "@gravity-ui/uikit";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";

const DesktopInstall = ({ canInstall }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let disposed = false;
    const listeners = Promise.all([
      listen("update-progress", ({ payload }) => {
        if (!disposed)
          setProgress(
            payload.total ? Math.min(100, (payload.downloaded / payload.total) * 100) : null
          );
      }),
      listen("update-installing", () => {
        if (!disposed) setInstalling(true);
      }),
    ]);
    return () => {
      disposed = true;
      listeners.then((stops) => stops.forEach((stop) => stop()));
    };
  }, []);

  const install = async () => {
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      await invoke("update_install");
    } catch (requestError) {
      setError(String(requestError));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    try {
      await invoke("update_cancel");
    } catch (requestError) {
      setError(String(requestError));
    }
  };

  return (
    <Flex direction="column" gap="spacing-3" minWidth="0">
      <Text color="secondary" wordBreak="break-word">
        {t(canInstall ? "desktopUpdate.installDescription" : "desktopUpdate.debianDescription")}
      </Text>
      {busy && (
        <Flex direction="column" gap="spacing-2" role="status">
          {progress === null ? <Loader size="s" /> : <Progress value={progress} />}
          <Text color="secondary">
            {t(installing ? "desktopUpdate.installing" : "desktopUpdate.downloading")}
          </Text>
        </Flex>
      )}
      {error && <Alert theme="danger" message={error} />}
      {canInstall && (
        <Flex>
          {busy ? (
            <Button size={size} view="outlined" onClick={cancel} disabled={installing}>
              {t("desktopUpdate.cancelDownload")}
            </Button>
          ) : (
            <Button size={size} view="action" onClick={install}>
              {t("desktopUpdate.downloadInstall")}
            </Button>
          )}
        </Flex>
      )}
    </Flex>
  );
};

export default DesktopInstall;
