import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Folder, Gear, Magnifier, Plus, Sliders, TrashBin } from "@gravity-ui/icons";
import {
  Alert,
  Box,
  Button,
  Divider,
  Flex,
  Icon,
  Menu,
  MenuDivider,
  MenuItem,
  PlaceholderContainer,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import ConfirmDialog from "../components/ConfirmDialog";
import { Failure, Loading } from "../components/layout/State";
import EntryList, { ListHeader } from "../components/vault/EntryList";
import { FolderItems } from "../components/vault/EntryMenu";
import EntryPane from "../components/vault/EntryPane";
import useEntryActions from "../hooks/useEntryActions";
import useEntryPane from "../hooks/useEntryPane";
import useMenuAction from "../hooks/useMenuAction";
import { useNotify } from "../hooks/useNotify";
import useShell from "../hooks/useShell";
import { WorkspaceContext } from "../hooks/WorkspaceContext";
import { ENTRY_FILTERS, ENTRY_SORTS, matchesSearch } from "../lib/entryFilters";
import { canActOnEntry } from "../lib/entrySelection";
import { getPageScrollTarget, getPageScrollTop } from "../lib/pageScroll";
import { analyzeVault } from "../lib/vaultHealth";

const siteName = (url) => {
  try {
    return new URL(url.includes("://") ? url : `https://${url}`).host;
  } catch {
    return url;
  }
};

const DamageNotice = () => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const { size } = useShell();
  const { damaged, damageCheckError } = useStoreState((state) => state.nedraModels.passwords);
  const { getDamaged, removeDamaged } = useStoreActions((actions) => actions.nedraModels.passwords);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = damaged.entries.length + damaged.attachments.length;
  if (damageCheckError) return <Failure message={damageCheckError} onRetry={getDamaged} />;
  if (!count) return null;
  return (
    <>
      <Alert
        theme="warning"
        layout="vertical"
        message={t("vault.damage.message", { count })}
        actions={
          <Button size={size} view="outlined-danger" onClick={() => setConfirming(true)}>
            {t("common.actions.remove")}
          </Button>
        }
      />
      <ConfirmDialog
        open={confirming}
        title={t("vault.damage.removeTitle")}
        confirmText={t("common.actions.deleteForever")}
        confirmColor="error"
        pending={busy}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await removeDamaged(damaged);
            setConfirming(false);
            notify(t("vault.damage.removed"), { theme: "success" });
          } catch (error) {
            notify(error.message, { theme: "danger" });
          } finally {
            setBusy(false);
          }
        }}
      >
        {t("vault.damage.removeMessage", { count })}
      </ConfirmDialog>
    </>
  );
};

const ViewMenu = ({ sort, onSort, filter, onFilter, onSelect }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  return (
    <Menu
      size={size}
      placement="bottom-end"
      aria-label={t("vault.view")}
      trigger={
        <Button
          size={size}
          view="outlined"
          selected={Boolean(filter)}
          title={t("vault.view")}
          aria-label={t("vault.view")}
        >
          <Icon data={Sliders} />
        </Button>
      }
    >
      {onSort &&
        Object.keys(ENTRY_SORTS).map((key) => (
          <MenuItem key={key} selected={sort === key} onClick={() => onSort(key)}>
            {t(`vault.sort.${key}`)}
          </MenuItem>
        ))}
      {onSort && <MenuDivider />}
      {ENTRY_FILTERS.map(({ key, labelKey }) => (
        <MenuItem
          key={key}
          selected={filter === key}
          onClick={() => onFilter(filter === key ? "" : key)}
        >
          {t(labelKey)}
        </MenuItem>
      ))}
      <MenuDivider />
      <MenuItem onClick={onSelect}>{t("vault.bulk.selectSeveral")}</MenuItem>
    </Menu>
  );
};

const SelectionBar = ({ entries, selected, onChange }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const actions = useEntryActions();
  const [busy, setBusy] = useState(false);
  const actionable = entries.filter(canActOnEntry);
  const run = async (operation) => {
    setBusy(true);
    if (await operation()) onChange(null);
    setBusy(false);
  };
  return (
    <Flex direction="column" gap="spacing-2" minWidth="0">
      <Flex alignItems="center" justifyContent="space-between" gap="spacing-2">
        <Text role="status">{t("vault.bulk.selected", { count: selected.length })}</Text>
        <Button size={size} view="flat" onClick={() => onChange(null)}>
          {t("common.actions.done")}
        </Button>
      </Flex>
      <Flex gap="spacing-2" wrap="wrap">
        <Button
          size={size}
          view="outlined"
          disabled={busy || selected.length === actionable.length}
          onClick={() => onChange(new Set(actionable.map((entry) => String(entry.id))))}
        >
          {t("vault.bulk.selectAll")}
        </Button>
        <Menu
          size={size}
          disabled={busy || !selected.length}
          trigger={
            <Button size={size} view="outlined" disabled={busy || !selected.length}>
              <Icon data={Folder} />
              {t("vault.bulk.move")}
            </Button>
          }
        >
          <FolderItems entries={selected} onMove={(id) => run(() => actions.move(selected, id))} />
        </Menu>
        <Button
          size={size}
          view="outlined-danger"
          disabled={busy || !selected.length}
          onClick={() => run(() => actions.trash(selected))}
        >
          <Icon data={TrashBin} />
          {t("vault.bulk.moveToTrash")}
        </Button>
      </Flex>
    </Flex>
  );
};

const EntriesPage = ({ place }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { id: folderId } = useParams();
  const { compact, sidebar, size } = useShell();
  const pane = useEntryPane();
  const actions = useEntryActions();
  const workspace = useContext(WorkspaceContext);
  const { passwords, loaded, error } = useStoreState((state) => state.nedraModels.passwords);
  const { folders, foldersLoaded } = useStoreState((state) => state.nedraModels.access);
  const get = useStoreActions((store) => store.nedraModels.passwords.get);

  const [search, setSearch] = useState(() => workspace.current.search);
  const [sort, setSort] = useState(() => workspace.current.sort);
  const [filter, setFilter] = useState("");
  const [selection, setSelection] = useState(null);
  const searchInput = useRef(null);
  const listScroll = useRef(0);
  const paneOpen = Boolean(pane.entry);

  useEffect(() => {
    workspace.current.search = "";
  }, [workspace]);

  useMenuAction("find", () => {
    if (compact && paneOpen) pane.close();
    window.requestAnimationFrame(() => {
      searchInput.current?.focus();
      searchInput.current?.select();
    });
  });

  // On phones the page has one scroll: remember where the list was while an entry is open.
  useEffect(() => {
    if (!compact || paneOpen) return undefined;
    getPageScrollTarget().scrollTo(0, listScroll.current);
    return undefined;
  }, [compact, paneOpen]);

  // Opening an entry narrows the rows and changes their height: keep the entry in view.
  const list = useRef(null);
  const lastEntry = useRef(null);
  useLayoutEffect(() => {
    if (pane.entry) lastEntry.current = pane.entry;
    if (compact || !lastEntry.current) return;
    list.current
      ?.querySelector(`[data-entry="${CSS.escape(lastEntry.current)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [compact, paneOpen, pane.entry]);

  const folder =
    place === "folder" ? folders.find((item) => String(item.id) === folderId) : undefined;
  const findings = useMemo(() => analyzeVault(passwords).flagged, [passwords]);
  const inPlace = useMemo(() => {
    if (place === "check") return findings.map((finding) => finding.entry);
    if (place === "favorites") return passwords.filter((entry) => entry.favorite);
    if (place === "folder")
      return passwords.filter((entry) => String(entry.folder_id) === folderId);
    return passwords;
  }, [place, folderId, passwords, findings]);
  const entries = useMemo(() => {
    const test = ENTRY_FILTERS.find(({ key }) => key === filter)?.test;
    const result = inPlace.filter(
      (entry) => (!test || test(entry)) && matchesSearch(entry, search)
    );
    return place === "check" ? result : result.toSorted(ENTRY_SORTS[sort]);
  }, [inPlace, filter, search, sort, place]);
  const selected = selection
    ? entries.filter((entry) => canActOnEntry(entry) && selection.has(String(entry.id)))
    : [];

  const reasons = useMemo(
    () =>
      new Map(
        findings.map(({ entry, weak, sharedWith, stale }) => [
          entry.id,
          [weak && "weak", sharedWith.length && "shared", stale && "stale"]
            .filter(Boolean)
            .map((reason) => t(`check.reasons.${reason}`))
            .join(", "),
        ])
      ),
    [findings, t]
  );
  // Without an open entry the list takes the whole width and shows more about each entry.
  const wide = !compact && !paneOpen;
  const columns = useMemo(() => {
    if (!wide) return undefined;
    const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium" });
    return [
      place === "check" && {
        key: "reason",
        labelKey: "check.reason",
        value: (entry) => reasons.get(entry.id),
      },
      { key: "username", labelKey: "entry.labels.username", value: (entry) => entry.username },
      { key: "url", labelKey: "entry.labels.website", value: (entry) => siteName(entry.url) },
      place !== "folder" && {
        key: "folder",
        labelKey: "common.fields.folder",
        value: (entry) => entry.folder,
      },
      sidebar && {
        key: "updated",
        labelKey: "vault.columns.updated",
        value: (entry) => date.format(new Date(entry.updated)),
      },
    ].filter(Boolean);
  }, [wide, sidebar, place, reasons, i18n.resolvedLanguage]);
  const [listActions] = useState(() => ({}));
  listActions.open = (id) => {
    if (compact) listScroll.current = getPageScrollTop();
    pane.open(id);
  };
  listActions.copy = (entry) => actions.copy(entry.password_value);
  const [openEntry] = useState(() => (id) => listActions.open(id));
  const [copyEntry] = useState(() => (entry) => listActions.copy(entry));

  const title =
    place === "folder" ? (folder?.name ?? t("common.fields.folder")) : t(`places.${place}`);
  const narrowed = Boolean(search.trim() || filter);
  const canAdd =
    place !== "check" && (place !== "folder" || ["owner", "write"].includes(folder?.access));

  const add = canAdd && (
    <Button size={size} view="action" onClick={() => pane.open("new")}>
      <Icon data={Plus} />
      {t("common.actions.add")}
    </Button>
  );
  const button = (label, onClick, view) => (
    <Button size={size} view={view} onClick={onClick}>
      {label}
    </Button>
  );
  const empty = () => {
    if (narrowed)
      return {
        title: t("vault.nothingFound"),
        actions: (
          <Flex gap="spacing-2" wrap="wrap" justifyContent="center">
            {button(t("vault.resetSearch"), () => {
              setSearch("");
              setFilter("");
            })}
            {place !== "all" &&
              search.trim() &&
              button(t("vault.searchEverywhere"), () => {
                workspace.current.search = search;
                navigate("/passwords");
              })}
          </Flex>
        ),
      };
    if (place === "check") return { title: t(passwords.length ? "check.clean" : "check.empty") };
    if (place === "favorites")
      return { title: t("vault.noFavorites"), description: t("vault.noFavoritesHint") };
    if (place === "folder") return { title: t("vault.emptyFolder") };
    return {
      title: t("vault.emptyTitle"),
      actions: button(t("vault.importEntries"), () => navigate("/settings/data")),
    };
  };

  const listPane = (
    <Flex
      direction="column"
      flexShrink={0}
      minWidth="0"
      width={paneOpen && !compact ? "clamp(300px, 30%, 480px)" : "100%"}
      height={compact ? undefined : "100%"}
      hidden={compact && paneOpen}
      style={compact && paneOpen ? { display: "none" } : undefined}
    >
      <Flex
        direction="column"
        gap="spacing-3"
        flexShrink={0}
        paddingInline="spacing-4"
        paddingBlock="spacing-4"
      >
        <Flex
          as="header"
          alignItems="center"
          justifyContent="space-between"
          gap="spacing-2"
          minHeight="36px"
        >
          <Box as="h1" margin="0" minWidth="0">
            <Text variant="subheader-3" wordBreak="break-word">
              {title}
            </Text>
          </Box>
          <Flex gap="spacing-1" flexShrink={0}>
            {folder?.can_manage && (
              <Button
                size={size}
                view="flat-secondary"
                component={Link}
                to={`/folders/${folder.id}/settings`}
                title={t("folders.settings")}
                aria-label={t("folders.settings")}
              >
                <Icon data={Gear} />
              </Button>
            )}
            {add}
          </Flex>
        </Flex>
        {place === "all" && <DamageNotice />}
        {error && loaded && <Failure message={error} onRetry={get} />}
        {selection ? (
          <SelectionBar entries={entries} selected={selected} onChange={setSelection} />
        ) : (
          inPlace.length > 0 && (
            <Flex gap="spacing-2" minWidth="0" maxWidth={wide ? "640px" : undefined}>
              <TextInput
                size={size}
                type="search"
                value={search}
                onUpdate={setSearch}
                hasClear
                controlRef={searchInput}
                startContent={
                  <Box paddingInlineStart="spacing-2">
                    <Icon data={Magnifier} />
                  </Box>
                }
                placeholder={t("vault.search")}
                controlProps={{ "aria-label": t("vault.search") }}
              />
              <ViewMenu
                sort={sort}
                onSort={
                  place === "check"
                    ? undefined
                    : (next) => {
                        workspace.current.sort = next;
                        setSort(next);
                      }
                }
                filter={filter}
                onFilter={setFilter}
                onSelect={() => setSelection(new Set())}
              />
            </Flex>
          )
        )}
      </Flex>
      <Box
        ref={list}
        flexGrow={1}
        minHeight="0"
        overflow={compact ? undefined : "auto"}
        paddingInline="spacing-2"
        paddingBlockEnd="spacing-4"
        style={{
          scrollPaddingBlock: "40px 24px",
          // Notifications must not cover the buttons of the last rows for good.
          paddingBlockEnd: wide ? 128 : undefined,
        }}
      >
        {!loaded ? (
          error ? (
            <Failure message={error} onRetry={get} />
          ) : (
            <Loading />
          )
        ) : entries.length ? (
          <>
            {columns && <ListHeader columns={columns} />}
            <EntryList
              label={title}
              entries={entries}
              openId={pane.entry}
              selection={selection}
              onSelectionChange={setSelection}
              onOpen={openEntry}
              onCopy={copyEntry}
              notes={place === "check" ? reasons : undefined}
              columns={columns}
            />
          </>
        ) : (
          <Flex justifyContent="center" paddingBlock="spacing-8">
            <PlaceholderContainer size="s" direction="column" align="center" {...empty()} />
          </Flex>
        )}
      </Box>
    </Flex>
  );

  if (place === "folder" && foldersLoaded && !folder)
    return (
      <Flex justifyContent="center" paddingBlock="spacing-10">
        <PlaceholderContainer
          size="s"
          direction="column"
          title={t("folders.missing")}
          actions={button(t("folders.toAll"), () => navigate("/passwords"))}
        />
      </Flex>
    );

  // Escape closes the pane, but first any menu or select that is open.
  const closeOnEscape = (event) => {
    if (event.key !== "Escape" || !paneOpen || event.defaultPrevented) return;
    const { currentTarget, target } = event;
    if (currentTarget.contains(target) && target.getAttribute("aria-expanded") !== "true")
      pane.close();
  };

  return (
    <Flex height={compact ? undefined : "100%"} minWidth="0" onKeyDown={closeOnEscape}>
      {listPane}
      {paneOpen && (
        <>
          {!compact && <Divider orientation="vertical" />}
          <Box
            as="section"
            aria-label={t("vault.browser.details")}
            flexGrow={1}
            minWidth="0"
            height={compact ? undefined : "100%"}
            overflow={compact ? undefined : "auto"}
          >
            <EntryPane folder={folder} findings={place === "check" ? findings : undefined} />
          </Box>
        </>
      )}
    </Flex>
  );
};

export default EntriesPage;
