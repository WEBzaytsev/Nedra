import { useEffect, useRef, useState } from "react";
import { Text } from "@gravity-ui/uikit";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import apiClient from "../api/client";
import ConnectRequest from "../components/ConnectRequest";

const REQUEST = /^[A-Za-z0-9_-]{43}$/;

export default function DesktopConnectPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const request = params.get("request") ?? "";
  const valid = REQUEST.test(request);
  const [state, setState] = useState(valid ? "loading" : "unavailable");
  const [device, setDevice] = useState(null);
  const started = useRef(false);

  useEffect(() => {
    if (!valid) return;
    apiClient
      .get(`/desktop/connections/${request}`)
      .then(({ data }) => {
        setDevice(data);
        setState("ready");
      })
      .catch(() => setState("unavailable"));
  }, [request, valid]);

  const answer = async (allow) => {
    if (started.current || !valid) return;
    started.current = true;
    setState("working");
    try {
      await apiClient.post("/desktop/connections/answer", { request, allow });
      setState(allow ? "approved" : "denied");
    } catch {
      setState("unavailable");
    }
  };

  const outcome = {
    unavailable: { theme: "danger", message: t("connectRequest.unavailable") },
    approved: { theme: "success", message: t("desktopConnect.approved") },
    denied: { theme: "info", message: t("connectRequest.denied") },
  }[state];

  return (
    <ConnectRequest
      title={t("desktopConnect.title")}
      description={t("desktopConnect.description")}
      details={
        device && [
          { name: t("desktopConnect.device"), value: device.device_name },
          { name: t("desktopConnect.platform"), value: device.platform },
          {
            name: t("desktopConnect.code"),
            value: (
              <Text variant="display-1" as="span" aria-label={device.code.split("").join(" ")}>
                {device.code}
              </Text>
            ),
          },
        ]
      }
      outcome={outcome}
      busy={state === "working"}
      onAnswer={answer}
    />
  );
}
