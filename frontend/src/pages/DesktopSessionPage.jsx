import { useEffect } from "react";
import { Alert, Container } from "@gravity-ui/uikit";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { DESKTOP_TICKET } from "../utils";

const TICKET = /^[A-Za-z0-9_-]{43}$/;

// The desktop app opens its server window here with a one-time ticket in the fragment.
export default function DesktopSessionPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ticket = new URLSearchParams(window.location.hash.slice(1)).get("ticket") ?? "";
  const valid = TICKET.test(ticket);

  useEffect(() => {
    window.history.replaceState(null, "", "/desktop-session");
    if (!valid) return;
    sessionStorage.setItem(DESKTOP_TICKET, ticket);
    navigate("/login", { replace: true });
  }, [navigate, ticket, valid]);

  if (valid) return null;
  return (
    <Container maxWidth="480px" paddingBlock="spacing-10">
      <Alert theme="danger" message={t("desktopConnect.sessionFailed")} />
    </Container>
  );
}
