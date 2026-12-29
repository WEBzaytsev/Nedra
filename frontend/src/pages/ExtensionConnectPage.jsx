import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import apiClient from "../api/client";
import ConnectRequest from "../components/ConnectRequest";
import { deliverToken, denyHandoff, parseHandoff } from "../lib/extensionHandoff";

export default function ExtensionConnectPage() {
  const { t } = useTranslation();
  const { hash } = useLocation();
  const [handoff] = useState(() => parseHandoff(hash));
  const [state, setState] = useState(handoff ? "ready" : "unavailable");
  const started = useRef(false);

  const answer = async (allow) => {
    if (started.current) return;
    started.current = true;
    if (!allow) {
      denyHandoff(handoff.request);
      setState("denied");
      return;
    }
    setState("working");
    try {
      const { data } = await apiClient.post("/extension/handoffs/approve", {
        ...handoff,
        origin: window.location.origin,
      });
      const accepted = await deliverToken({ request: handoff.request, redeem: data.redeem });
      setState(accepted ? "approved" : "silent");
    } catch {
      setState("unavailable");
    }
  };

  const outcome = {
    unavailable: { theme: "danger", message: t("connectRequest.unavailable") },
    silent: { theme: "danger", message: t("extensionConnect.silent") },
    approved: { theme: "success", message: t("extensionConnect.approved") },
    denied: { theme: "info", message: t("connectRequest.denied") },
  }[state];

  return (
    <ConnectRequest
      title={t("extensionConnect.title")}
      description={t("extensionConnect.description")}
      details={handoff && [{ name: t("extensionConnect.browser"), value: handoff.browser }]}
      outcome={outcome}
      busy={state === "working"}
      onAnswer={answer}
    />
  );
}
