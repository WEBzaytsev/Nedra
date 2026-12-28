import { useEffect, useState } from "react";
import { Alert, Container } from "@gravity-ui/uikit";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import apiClient from "../api/client";
import { DESKTOP_WINDOW } from "../utils";

const TICKET = /^[A-Za-z0-9_-]{43}$/;

// The desktop app opens its server window here with a one-time ticket in the fragment.
// The window trades it for a key that binds every sign-in of this window to its connection.
export default function DesktopSessionPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get("ticket") ?? "";
    window.history.replaceState(null, "", "/desktop-session");
    if (!TICKET.test(ticket)) {
      setFailed(true);
      return;
    }
    apiClient
      .post("/desktop/connections/window", { ticket })
      .then(({ data }) => {
        sessionStorage.setItem(DESKTOP_WINDOW, data.window);
        navigate("/login", { replace: true });
      })
      .catch(() => setFailed(true));
  }, [navigate]);

  if (!failed) return null;
  return (
    <Container maxWidth="480px" paddingBlock="spacing-10">
      <Alert theme="danger" message={t("desktopConnect.sessionFailed")} />
    </Container>
  );
}
