import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRightFromSquare,
  Bars,
  Folder,
  Gear,
  Globe,
  HeartPulse,
  Lock,
  Persons,
  Plus,
  Star,
  TrashBin,
  Xmark,
} from "@gravity-ui/icons";
import {
  Box,
  Button,
  Divider,
  Drawer,
  Flex,
  Icon,
  Label,
  List,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import { endSession } from "../api/session";
import { useColorMode } from "../hooks/useColorMode";
import useMenuAction from "../hooks/useMenuAction";
import { useNotify } from "../hooks/useNotify";
import useShell from "../hooks/useShell";
import { WorkspaceContext } from "../hooks/WorkspaceContext";
import { analyzeVault } from "../lib/vaultHealth";
import { IS_DESKTOP } from "../platform";
import { getCurrentUser } from "../utils";
import BrandMark from "./BrandMark";

const Item = ({ to, icon, label, end, selected, onClick, ...props }) => (
  <List.ItemView
    {...(to ? { component: Link, to } : { component: "button", type: "button" })}
    size="l"
    selected={selected}
    selectionStyle="highlight"
    aria-current={selected ? "page" : undefined}
    startContent={<Icon data={icon} />}
    endContent={end}
    onClick={onClick}
    {...props}
  >
    <Text ellipsis title={label}>
      {label}
    </Text>
  </List.ItemView>
);

const Count = ({ children }) => (children ? <Text color="secondary">{children}</Text> : undefined);

const NewFolder = ({ onClose, onCreated }) => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const createFolder = useStoreActions((actions) => actions.nedraModels.access.createFolder);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      onCreated(await createFolder(name.trim()));
    } catch (error) {
      notify(error.message, { theme: "danger" });
      setBusy(false);
    }
  };
  return (
    <Flex
      as="form"
      gap="spacing-1"
      paddingInline="spacing-2"
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <TextInput
        size="l"
        autoFocus
        value={name}
        onUpdate={setName}
        disabled={busy}
        placeholder={t("folders.name")}
        controlProps={{ "aria-label": t("folders.name"), maxLength: 255 }}
      />
      <Button size="l" view="action" type="submit" loading={busy} disabled={!name.trim()}>
        {t("common.actions.create")}
      </Button>
      <Button size="l" view="flat" onClick={onClose} aria-label={t("common.actions.cancel")}>
        <Icon data={Xmark} />
      </Button>
    </Flex>
  );
};

const Navigation = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { mode, setMode } = useColorMode();
  const { sidebar } = useShell();
  const workspace = useContext(WorkspaceContext);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const menuButton = useRef(null);
  const user = getCurrentUser();

  const { passwords, trash } = useStoreState((state) => state.nedraModels.passwords);
  const folders = useStoreState((state) => state.nedraModels.access.folders);
  const checkEnabled = useStoreState(
    (state) =>
      state.nedraModels.settings.loaded && state.nedraModels.settings.settings.update_check_enabled
  );
  const updateAvailable = useStoreState((state) => state.nedraModels.updates.updateAvailable);
  const { checkForUpdates, fetchVersion } = useStoreActions(
    (actions) => actions.nedraModels.updates
  );

  useEffect(() => {
    fetchVersion();
  }, [fetchVersion]);
  useEffect(() => {
    if (checkEnabled) checkForUpdates();
  }, [checkEnabled, checkForUpdates]);

  const close = () => {
    setDrawerOpen(false);
    setCreating(false);
  };
  const addEntry = (prefill) => {
    workspace.current.prefill = prefill;
    navigate("/passwords?entry=new");
  };
  useMenuAction("settings", () => navigate("/settings/security"));
  useMenuAction("check-updates", () => navigate("/settings/updates"));
  useMenuAction("import", () => navigate("/settings/data"));
  useMenuAction("backup", () => navigate("/settings/data"));
  useMenuAction("trash", () => navigate("/trash"));
  useMenuAction("health", () => navigate("/check"));
  useMenuAction("new-login", () => addEntry(null));
  useMenuAction("new-note", () => addEntry({ kind: "note" }));
  useMenuAction("lock", () => endSession());
  useMenuAction("toggle-theme", () => setMode(mode === "dark" ? "light" : "dark"));

  const flagged = useMemo(() => analyzeVault(passwords).flagged.length, [passwords]);
  const counts = useMemo(() => {
    const result = new Map();
    for (const { folder_id: id } of passwords)
      if (id != null) result.set(id, (result.get(id) ?? 0) + 1);
    return result;
  }, [passwords]);
  const names = folders.map((folder) => folder.name);
  const visibleFolders = folders
    .filter((folder) => folder.access || folder.can_manage)
    .toSorted((first, second) => first.name.localeCompare(second.name));

  const link = (to, icon, label, end) => (
    <Item
      key={to}
      to={to}
      icon={icon}
      label={label}
      end={end}
      selected={pathname === to}
      onClick={close}
    />
  );
  const within = (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`);

  const content = (
    <Flex
      direction="column"
      height="100dvh"
      minHeight="0"
      width={sidebar ? "100%" : "min(100vw, 320px)"}
    >
      <Flex alignItems="center" justifyContent="space-between" padding="spacing-3" flexShrink={0}>
        <Button component={Link} to="/passwords" view="flat" size="l" onClick={close}>
          <Button.Icon>{({ size }) => <BrandMark width={size} height={size} />}</Button.Icon>
          <Text variant="subheader-2">Nedra</Text>
        </Button>
        {!sidebar && (
          <Button size="xl" view="flat" aria-label={t("common.actions.close")} onClick={close}>
            <Icon data={Xmark} />
          </Button>
        )}
      </Flex>
      <Flex
        as="nav"
        aria-label={t("navigation.places")}
        direction="column"
        gap="spacing-5"
        paddingInline="spacing-2"
        paddingBlockEnd="spacing-4"
        flexGrow={1}
        minHeight="0"
        overflow="auto"
      >
        <Flex direction="column" gap="spacing-1">
          {link("/passwords", Lock, t("places.all"), <Count>{passwords.length}</Count>)}
          {link("/favorites", Star, t("places.favorites"))}
          {link(
            "/check",
            HeartPulse,
            t("places.check"),
            flagged ? <Label theme="warning">{flagged}</Label> : undefined
          )}
          {link("/trash", TrashBin, t("places.trash"), <Count>{trash.length}</Count>)}
        </Flex>
        <Flex direction="column" gap="spacing-1">
          <Flex
            alignItems="center"
            justifyContent="space-between"
            paddingInlineStart="spacing-3"
            minHeight="36px"
          >
            <Text color="secondary">{t("folders.title")}</Text>
            <Button
              size="m"
              view="flat-secondary"
              aria-label={t("folders.create")}
              title={t("folders.create")}
              onClick={() => setCreating(true)}
            >
              <Icon data={Plus} />
            </Button>
          </Flex>
          {creating && (
            <NewFolder
              onClose={() => setCreating(false)}
              onCreated={(folder) => {
                close();
                navigate(`/folders/${folder.id}`);
              }}
            />
          )}
          {visibleFolders.map((folder) => (
            <Item
              key={folder.id}
              to={`/folders/${folder.id}`}
              icon={Folder}
              label={
                names.indexOf(folder.name) === names.lastIndexOf(folder.name)
                  ? folder.name
                  : `${folder.name} · ${folder.owner_username}`
              }
              end={<Count>{counts.get(folder.id)}</Count>}
              selected={within(`/folders/${folder.id}`)}
              onClick={close}
            />
          ))}
        </Flex>
      </Flex>
      <Divider />
      <Flex direction="column" gap="spacing-1" padding="spacing-2" flexShrink={0}>
        {user?.role === "admin" && (
          <Item
            to="/users"
            icon={Persons}
            label={t("places.users")}
            selected={within("/users") || within("/groups")}
            onClick={close}
          />
        )}
        <Item
          to="/settings/security"
          icon={Gear}
          label={t("places.settings")}
          end={
            updateAvailable ? <Label theme="info">{t("settings.updateBadge")}</Label> : undefined
          }
          selected={within("/settings")}
          onClick={close}
        />
        {IS_DESKTOP && (
          <Item
            icon={Globe}
            label={t("desktopGate.changeVault")}
            onClick={() => window.dispatchEvent(new Event("nedra-select-server"))}
          />
        )}
        <Item
          icon={ArrowRightFromSquare}
          label={t("auth.logOut")}
          end={
            <Text color="secondary" ellipsis style={{ maxWidth: 110 }}>
              {user?.username}
            </Text>
          }
          onClick={() => endSession()}
        />
      </Flex>
    </Flex>
  );

  if (sidebar)
    return (
      <Flex as="aside" width="256px" flexShrink={0} height="100%" backgroundColor="generic">
        <Box flexGrow={1} minWidth="0">
          {content}
        </Box>
        <Divider orientation="vertical" />
      </Flex>
    );
  return (
    <Flex as="header" direction="column" flexShrink={0}>
      <Flex alignItems="center" gap="spacing-2" paddingInline="spacing-2" paddingBlock="spacing-1">
        <Button
          ref={menuButton}
          size="xl"
          view="flat"
          aria-label={t("navigation.menu")}
          onClick={() => setDrawerOpen(true)}
        >
          <Icon data={Bars} />
        </Button>
        <Text variant="subheader-2">Nedra</Text>
      </Flex>
      <Divider />
      <Drawer
        open={drawerOpen}
        onOpenChange={(open) => (open ? setDrawerOpen(true) : close())}
        placement="left"
        size="auto"
        returnFocus={menuButton}
        aria-label={t("navigation.menu")}
      >
        {content}
      </Drawer>
    </Flex>
  );
};

export default Navigation;
