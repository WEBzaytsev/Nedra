import {
  ArrowUpRightFromSquare,
  Clock,
  Copy,
  CopyPlus,
  Folder,
  Pencil,
  PersonPlus,
  SquareCheck,
  Star,
  StarFill,
  TrashBin,
} from "@gravity-ui/icons";
import { Icon, Menu, MenuDivider, MenuItem } from "@gravity-ui/uikit";
import { useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import useEntryActions from "../../hooks/useEntryActions";
import useEntryPane from "../../hooks/useEntryPane";
import useShell from "../../hooks/useShell";
import { canActOnEntry, commonOwnerFolders } from "../../lib/entrySelection";

export const FolderItems = ({ entries, onMove }) => {
  const { t } = useTranslation();
  const folders = useStoreState((state) => state.nedraModels.access.folders);
  const current = entries.every((entry) => entry.folder_id === entries[0]?.folder_id)
    ? (entries[0]?.folder_id ?? null)
    : undefined;
  const targets = commonOwnerFolders(
    entries,
    folders.filter((folder) => ["owner", "write"].includes(folder.access))
  );
  return [
    ...targets.map((folder) => (
      <MenuItem key={folder.id} selected={folder.id === current} onClick={() => onMove(folder.id)}>
        {folder.name}
      </MenuItem>
    )),
    <MenuItem key="none" selected={current === null} onClick={() => onMove(null)}>
      {t("vault.bulk.noFolder")}
    </MenuItem>,
  ];
};

// Everything that can be done with one entry; used by the row, the right click and the open entry.
const EntryMenu = ({ entry, onSelect, onOpenChange, ...props }) => {
  const { t } = useTranslation();
  const { compact } = useShell();
  const pane = useEntryPane();
  const actions = useEntryActions();
  const note = entry.kind === "note";
  const writable = canActOnEntry(entry);
  const item = (icon, label, onClick, extra) => (
    <MenuItem icon={<Icon data={icon} />} onClick={onClick} {...extra}>
      {label}
    </MenuItem>
  );
  return (
    <Menu
      {...props}
      onOpenChange={onOpenChange}
      size={compact ? "xl" : "l"}
      aria-label={t("vault.context.actions", { name: entry.password_name })}
    >
      {!note &&
        entry.username &&
        item(Copy, t("vault.columns.copyUsername"), () => actions.copy(entry.username))}
      {item(Copy, t(note ? "vault.browser.copyNote" : "vault.columns.copyPassword"), () =>
        actions.copy(entry.password_value)
      )}
      {entry.totp_secret && item(Copy, t("totp.copy"), () => actions.copyTotp(entry))}
      {entry.url &&
        item(ArrowUpRightFromSquare, t("vault.columns.openWebsite"), () =>
          actions.openWebsite(entry)
        )}
      {!note &&
        entry.password_history?.length > 0 &&
        item(Clock, t("entry.history.title"), () => pane.openView(entry.id, "history"))}
      {writable && (
        <>
          <MenuDivider />
          {item(Pencil, t("common.actions.edit"), () => pane.openView(entry.id, "edit"))}
          {item(
            entry.favorite ? StarFill : Star,
            t(entry.favorite ? "vault.columns.removeFavorite" : "vault.columns.markFavorite"),
            () => actions.toggleFavorite(entry)
          )}
          {entry.access === "owner" &&
            item(PersonPlus, t("sharing.manage"), () => pane.openView(entry.id, "access"))}
          <Menu
            size={compact ? "xl" : "l"}
            trigger={<MenuItem icon={<Icon data={Folder} />}>{t("vault.bulk.move")}</MenuItem>}
          >
            <FolderItems entries={[entry]} onMove={(id) => actions.move([entry], id)} />
          </Menu>
          {item(CopyPlus, t("vault.context.duplicate"), () => {
            actions.prepareDuplicate(entry);
            pane.openView("new");
          })}
          {onSelect && item(SquareCheck, t("vault.bulk.select"), onSelect)}
          <MenuDivider />
          {item(TrashBin, t("vault.bulk.moveToTrash"), () => actions.trash([entry]), {
            theme: "danger",
          })}
        </>
      )}
    </Menu>
  );
};

export default EntryMenu;
