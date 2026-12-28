import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BrowserRouter as Router, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useStoreActions } from "easy-peasy";
import { Box, Button, Container, Flex, Text, ToasterComponent } from "@gravity-ui/uikit";

import DesktopGate from "./platform/DesktopGate";
import { IS_DESKTOP } from "./platform";
import apiClient from "./api/client";
import PairingDialog from "./components/extension/PairingDialog";
import Page from "./components/layout/Page";
import Navigation from "./components/Navigation";
import MasterPasswordForm from "./components/settings/MasterPasswordForm";
import { ColorModeProvider } from "./hooks/useColorMode";
import useAutoLogout from "./hooks/useAutoLogout";
import routes from "./routes";
import { getCurrentUser, isAuth, setCurrentUser } from "./utils";
import { setMenuUnlocked } from "./platform/menu";
import { DockContext } from "./hooks/DockContext";
import { useNotify } from "./hooks/useNotify";
import useShell from "./hooks/useShell";
import { WorkspaceContext, createWorkspace } from "./hooks/WorkspaceContext";
import { endSession } from "./api/session";
import { captureHandoff, clearHandoff, deliverToken, pendingHandoff } from "./lib/extensionHandoff";

const ExtensionHandoff = ({ handoff, onLeave }) => {
  const { t } = useTranslation();
  const [state, setState] = useState("ready");
  const started = useRef(false);
  const active = useRef(true);
  const connectButton = useRef(null);
  const leaveButton = useRef(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (
      state !== "ready" &&
      state !== "connecting" &&
      (document.activeElement === document.body || document.activeElement === connectButton.current)
    ) {
      leaveButton.current?.focus();
    }
  }, [state]);
  const connect = async () => {
    if (started.current) return;
    started.current = true;
    setState("connecting");
    try {
      const { data } = await apiClient.post("/extension/handoffs/approve", {
        request: handoff.request,
        tab: handoff.tab,
        browser: handoff.browser,
        client: handoff.client,
        origin: window.location.origin,
      });
      if (!active.current) return;
      if (!(await deliverToken({ request: handoff.request, redeem: data.redeem }))) {
        if (active.current) setState("waiting");
        return;
      }
      if (!active.current) return;
      clearHandoff();
      setState("connected");
    } catch {
      if (active.current) setState("error");
    }
  };
  return (
    <Container paddingBlock="spacing-6" gutters="spacing-6">
      <Box as="main" maxWidth="480px">
        <Text as="h1" variant="header-1">
          {t("extension.handoff.title")}
        </Text>
        <p>{t("extension.handoff.scope")}</p>
        {(state === "ready" || state === "connecting") && (
          <Button
            ref={connectButton}
            view="action"
            size="xl"
            disabled={state === "connecting"}
            onClick={connect}
          >
            {t("extension.handoff.connect", { browser: handoff.browser })}
          </Button>
        )}
        {state === "connecting" && <p role="status">{t("extension.handoff.connecting")}</p>}
        {state === "waiting" && <p role="alert">{t("extension.handoff.waiting")}</p>}
        {state === "connected" && <p role="status">{t("extension.handoff.connected")}</p>}
        {state === "error" && <p role="alert">{t("extension.handoff.error")}</p>}
        <Flex marginBlockStart="spacing-4">
          <Button
            ref={leaveButton}
            view={state === "ready" || state === "connecting" ? "flat-secondary" : "normal"}
            size="xl"
            disabled={state === "connecting"}
            onClick={onLeave}
          >
            {t("extension.handoff.leave")}
          </Button>
        </Flex>
      </Box>
    </Container>
  );
};

const RequiredPasswordChange = ({ onChanged }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  return (
    <Page
      title={t("auth.changeTemporaryPassword")}
      actions={
        <Button size={size} view="flat-secondary" onClick={() => endSession()}>
          {t("auth.logOut")}
        </Button>
      }
    >
      <Text color="secondary">{t("auth.passwordChangeRequired")}</Text>
      <MasterPasswordForm onChanged={onChanged} />
    </Page>
  );
};

const useVaultData = (enabled) => {
  const { notify } = useNotify();
  const { get, getTrash, getDamaged } = useStoreActions((actions) => actions.nedraModels.passwords);
  const getFolders = useStoreActions((actions) => actions.nedraModels.access.getFolders);
  const getSettings = useStoreActions((actions) => actions.nedraModels.settings.get);
  useEffect(() => {
    if (!enabled) return;
    const report = (error) => notify(error.message, { theme: "danger" });
    getSettings();
    get();
    getDamaged();
    getTrash().catch(report);
    getFolders().catch(report);
  }, [enabled, get, getTrash, getDamaged, getFolders, getSettings, notify]);
};

const AppContent = () => {
  useAutoLogout();

  const authed = isAuth();
  const navigate = useNavigate();
  const { compact, sidebar } = useShell();
  const main = useRef(null);
  const workspace = useRef(null);
  workspace.current ??= createWorkspace();
  const [handoff, setHandoff] = useState(() => captureHandoff() ?? pendingHandoff());
  const leaveHandoff = () => {
    clearHandoff();
    setHandoff(null);
    navigate("/passwords", { replace: true });
    window.requestAnimationFrame(() => main.current?.focus());
  };
  const [currentUser, setUser] = useState(getCurrentUser);
  const passwordChangeRequired = Boolean(currentUser?.must_change_password);
  const ready = authed && !passwordChangeRequired;
  useVaultData(ready);

  useEffect(() => {
    setMenuUnlocked(authed);
    if (!authed) workspace.current = createWorkspace();
  }, [authed]);

  useEffect(() => {
    if (!ready) return;
    apiClient
      .get("/auth/me")
      .then(({ data }) => {
        setCurrentUser(data);
        setUser(data);
      })
      .catch(() => {});
  }, [ready]);

  const appRoutes = (
    <Routes>
      {routes.map((route) => (
        <Route key={route.path} path={route.path} element={route.element} />
      ))}
      <Route path="*" element={<Navigate to="/passwords" replace />} />
    </Routes>
  );

  if (!authed) return appRoutes;
  if (passwordChangeRequired) return <RequiredPasswordChange onChanged={setUser} />;
  if (handoff) return <ExtensionHandoff handoff={handoff} onLeave={leaveHandoff} />;

  return (
    <WorkspaceContext.Provider value={workspace}>
      <Flex
        direction={sidebar ? "row" : "column"}
        height={compact ? undefined : "100dvh"}
        overflow={compact ? undefined : "hidden"}
      >
        <Navigation />
        <Box
          as="main"
          ref={main}
          tabIndex={-1}
          flexGrow={1}
          minWidth="0"
          minHeight="0"
          style={{ outline: 0 }}
        >
          {appRoutes}
        </Box>
      </Flex>
    </WorkspaceContext.Provider>
  );
};

const AppFrame = () => {
  const { compact } = useShell();
  const [dock, setDock] = useState(null);
  const [viewportHeight, setViewportHeight] = useState();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!compact || !viewport) return undefined;

    const resize = () =>
      setViewportHeight(
        viewport.scale === 1 ? `${viewport.height + viewport.offsetTop}px` : undefined
      );
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [compact]);
  return (
    <DockContext.Provider value={dock}>
      <Flex
        direction="column"
        height={compact ? (viewportHeight ?? "100dvh") : undefined}
        overflow={compact ? "hidden" : undefined}
      >
        <Box
          flexGrow={1}
          minHeight="0"
          overflow={compact ? "auto" : undefined}
          qa={compact ? "page-scroll" : undefined}
        >
          <DesktopGate>
            <AppContent />
            {IS_DESKTOP && <PairingDialog />}
          </DesktopGate>
        </Box>
        {compact ? (
          <Box
            flexShrink={0}
            maxHeight="40dvh"
            overflow="auto"
            paddingInline="spacing-2"
            aria-live="polite"
            aria-relevant="additions text"
          >
            <ToasterComponent hasPortal={false} mobile />
          </Box>
        ) : (
          <ToasterComponent />
        )}
        {compact && <footer ref={setDock} className="nedra-dock" />}
      </Flex>
    </DockContext.Provider>
  );
};

const App = () => (
  <Router>
    <ColorModeProvider>
      <AppFrame />
    </ColorModeProvider>
  </Router>
);

export default App;
