import { memo, useState } from "react";
import { Copy, EllipsisVertical, FileText, Key, StarFill } from "@gravity-ui/icons";
import { Button, Checkbox, Flex, Icon, List, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";
import { canActOnEntry } from "../../lib/entrySelection";
import EntryMenu from "./EntryMenu";

const pointTrigger = (x, y) => ({
  getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
});

const EntryList = ({
  label,
  entries,
  openId,
  selection,
  onSelectionChange,
  onOpen,
  onCopy,
  notes,
}) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [menu, setMenu] = useState(null);

  const toggle = (id) => {
    const next = new Set(selection);
    if (!next.delete(id)) next.add(id);
    onSelectionChange(next);
  };
  const openMenu = (entry, element, point) => {
    if (selection) return;
    const box = element.getBoundingClientRect();
    setMenu({
      entry,
      element,
      trigger: pointTrigger(point?.x ?? box.left, point?.y ?? box.bottom),
    });
  };
  const closeMenu = () => {
    menu?.element.focus({ preventScroll: true });
    setMenu(null);
  };

  return (
    <>
      <List
        role="grid"
        aria-label={label}
        size="xl"
        items={entries}
        activateOnHover={false}
        getItemId={(entry) => String(entry.id)}
        getItemTextValue={(entry) => entry.password_name}
        getItemDisabled={(entry) => Boolean(selection) && !canActOnEntry(entry)}
        onItemAction={(id) => (selection ? toggle(id) : onOpen(id))}
        renderItem={({ item: entry, id }, { getItemProps, getItemViewProps, getCellProps }) => (
          <List.ItemView
            {...getItemProps({
              onContextMenu: (event) => {
                if (event.shiftKey || selection) return;
                event.preventDefault();
                openMenu(entry, event.currentTarget, { x: event.clientX, y: event.clientY });
              },
              onKeyDown: (event) => {
                if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                  event.preventDefault();
                  openMenu(entry, event.currentTarget);
                }
              },
            })}
            {...getItemViewProps()}
            selected={selection ? selection.has(id) : id === openId}
            selectionStyle="highlight"
            aria-current={!selection && id === openId ? "true" : undefined}
            startContent={
              <span {...getCellProps()}>
                {selection ? (
                  <Checkbox
                    size="l"
                    checked={selection.has(id)}
                    disabled={!canActOnEntry(entry)}
                    onUpdate={() => toggle(id)}
                    controlProps={{
                      tabIndex: -1,
                      "aria-label": t("vault.bulk.selectEntry", { name: entry.password_name }),
                    }}
                  />
                ) : (
                  <Text color="secondary">
                    <Icon data={entry.kind === "note" ? FileText : Key} />
                  </Text>
                )}
              </span>
            }
            endContent={
              !selection && (
                <Flex gap="spacing-1" alignItems="center">
                  <span {...getCellProps()}>
                    <Button
                      tabIndex={-1}
                      size={size}
                      view="flat-secondary"
                      title={t(
                        entry.kind === "note"
                          ? "vault.browser.copyNote"
                          : "vault.columns.copyPassword"
                      )}
                      aria-label={`${t(entry.kind === "note" ? "vault.browser.copyNote" : "vault.columns.copyPassword")}: ${entry.password_name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onCopy(entry);
                      }}
                    >
                      <Icon data={Copy} />
                    </Button>
                  </span>
                  <span {...getCellProps()}>
                    <Button
                      tabIndex={-1}
                      size={size}
                      view="flat-secondary"
                      aria-haspopup="menu"
                      title={t("common.actions.more")}
                      aria-label={t("vault.context.actions", { name: entry.password_name })}
                      onClick={(event) => {
                        event.stopPropagation();
                        openMenu(entry, event.currentTarget);
                      }}
                    >
                      <Icon data={EllipsisVertical} />
                    </Button>
                  </span>
                </Flex>
              )
            }
          >
            <Flex direction="column" minWidth="0" {...getCellProps()}>
              <Flex alignItems="center" gap="spacing-1" minWidth="0">
                <Text ellipsis title={entry.password_name}>
                  {entry.password_name}
                </Text>
                {entry.favorite && (
                  <Text color="secondary">
                    <Icon data={StarFill} size={12} />
                  </Text>
                )}
              </Flex>
              {(notes?.get(entry.id) ?? entry.username) && (
                <Text variant="caption-2" color="secondary" ellipsis>
                  {notes?.get(entry.id) ?? entry.username}
                </Text>
              )}
            </Flex>
          </List.ItemView>
        )}
      />
      {menu && (
        <EntryMenu
          entry={menu.entry}
          open
          trigger={menu.trigger}
          onOpenChange={(open) => !open && closeMenu()}
          onSelect={
            onSelectionChange && (() => onSelectionChange(new Set([String(menu.entry.id)])))
          }
        />
      )}
    </>
  );
};

export default memo(EntryList);
