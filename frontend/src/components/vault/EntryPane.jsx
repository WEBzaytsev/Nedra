import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, EllipsisVertical, Pencil, Xmark } from "@gravity-ui/icons";
import { Alert, Box, Button, Flex, Icon, PlaceholderContainer, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import apiClient from "../../api/client";
import useEntryPane from "../../hooks/useEntryPane";
import { useNotify } from "../../hooks/useNotify";
import useShell from "../../hooks/useShell";
import { WorkspaceContext } from "../../hooks/WorkspaceContext";
import { createEntryDraftStore } from "../../lib/entryDraft";
import { EMPTY_FORM, sameForm, toForm } from "../../lib/entryForm";
import { canActOnEntry } from "../../lib/entrySelection";
import { getPageScrollTarget } from "../../lib/pageScroll";
import { getCurrentUser } from "../../utils";
import Dock, { BackButton } from "../layout/Dock";
import { Failure, Loading } from "../layout/State";
import EntryAccess from "./EntryAccess";
import EntryForm from "./EntryForm";
import EntryHistory from "./EntryHistory";
import EntryMenu from "./EntryMenu";
import { SideTask } from "./EntrySide";
import EntryView from "./EntryView";

// Inputs wider than this are hard to scan.
const FORM_WIDTH = "1280px";

const useWritableFolders = (ownerId) => {
  const folders = useStoreState((state) => state.nedraModels.access.folders);
  return useMemo(
    () =>
      folders.filter(
        (folder) =>
          ["owner", "write"].includes(folder.access) &&
          (ownerId === undefined || folder.owner_id === ownerId)
      ),
    [folders, ownerId]
  );
};

const Frame = ({ title, subtitle, actions, dock, onBack, view, maxWidth, children }) => {
  const { t } = useTranslation();
  const { compact, size } = useShell();
  const root = useRef(null);
  const heading = useRef(null);
  useEffect(() => {
    if (compact) getPageScrollTarget().scrollTo(0, 0);
    // A form has already put the focus into its field.
    if (!root.current.contains(document.activeElement))
      heading.current.focus({ preventScroll: true });
  }, [compact, view]);
  return (
    <Flex
      ref={root}
      direction="column"
      gap="spacing-5"
      minWidth="0"
      maxWidth={maxWidth}
      padding={compact ? "spacing-4" : "spacing-6"}
    >
      <Flex as="header" gap="spacing-2" alignItems="flex-start" minWidth="0">
        {!compact && onBack && (
          <Button
            size={size}
            view="flat-secondary"
            aria-label={t("navigation.back")}
            onClick={onBack}
          >
            <Icon data={ArrowLeft} />
          </Button>
        )}
        <Flex direction="column" flexGrow={1} minWidth="0" paddingBlock="spacing-1">
          <Box as="h2" margin="0" ref={heading} tabIndex={-1} style={{ outline: 0 }}>
            <Text variant="subheader-3" wordBreak="break-word">
              {title}
            </Text>
          </Box>
          {subtitle && (
            <Text color="secondary" wordBreak="break-word">
              {subtitle}
            </Text>
          )}
        </Flex>
        {actions}
      </Flex>
      {children}
      {compact && dock}
    </Flex>
  );
};

const MissingEntry = () => {
  const { t } = useTranslation();
  const pane = useEntryPane();
  const { size } = useShell();
  return (
    <Flex direction="column" padding="spacing-6">
      <PlaceholderContainer
        size="s"
        direction="column"
        title={t("entry.missing")}
        actions={
          <Button size={size} onClick={pane.close}>
            {t("vault.browser.back")}
          </Button>
        }
      />
    </Flex>
  );
};

const NewEntry = ({ folder }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const { notify } = useNotify();
  const pane = useEntryPane();
  const workspace = useContext(WorkspaceContext);
  const { create, setShare } = useStoreActions((actions) => actions.nedraModels.passwords);
  const folders = useWritableFolders();
  const [prefill] = useState(() => workspace.current.prefill);
  const [draft, setDraft] = useState(null);
  const [draftFailed, setDraftFailed] = useState(false);
  const folderId = folder && ["owner", "write"].includes(folder.access) ? folder.id : null;
  const blank = {
    ...EMPTY_FORM,
    folder: folderId ? folder.name : "",
    folder_id: folderId,
  };

  useEffect(() => {
    let active = true;
    workspace.current.prefill = null;
    apiClient
      .get("/auth/entry-draft-key")
      .then(({ data }) => {
        if (data.user_id !== getCurrentUser()?.id) throw new Error("Draft owner changed");
        const store = createEntryDraftStore(data);
        let restored = null;
        try {
          restored = store.read();
        } catch {
          store.clear();
        }
        return { store, restored };
      })
      .catch(() => ({ store: null, restored: null }))
      .then((result) => {
        if (!active) return;
        setDraft(result);
        setDraftFailed(!result.store);
      });
    return () => {
      active = false;
    };
  }, [workspace]);

  if (!draft) return <Loading />;
  // A prepared copy wins over the draft; the kind chosen in the menu does not.
  const restored = prefill?.password_name ? null : draft.restored;
  const initial = restored ? toForm(restored) : prefill ? { ...blank, ...toForm(prefill) } : blank;

  const write = (form) => {
    try {
      if (!form || sameForm(form, blank)) draft.store?.clear();
      else draft.store?.write(form);
      setDraftFailed(!draft.store);
    } catch {
      setDraftFailed(true);
    }
  };
  return (
    <EntryForm
      key={restored ? "draft" : "blank"}
      initial={initial}
      folders={folders}
      onChange={write}
      onSubmit={async (payload, shares) => {
        const id = await create(payload);
        write(null);
        const failed = [];
        for (const { userId, username, permission, expiresAt } of shares) {
          try {
            if (!id) throw new Error("Unknown entry");
            await setShare({ entryId: id, userId, permission, expiresAt });
          } catch {
            failed.push(username);
          }
        }
        if (failed.length)
          notify(t("access.notGranted", { names: failed.join(", ") }), { theme: "danger" });
        notify(
          t(
            payload.kind === "note"
              ? "vault.messages.noteCreated"
              : "vault.messages.passwordCreated"
          ),
          { theme: "success" }
        );
        if (id) pane.finish(id);
        else pane.close();
      }}
    >
      {draftFailed && <Alert theme="warning" message={t("entry.draft.failed")} />}
      {restored && (
        <Flex alignItems="center" gap="spacing-2" wrap="wrap">
          <Text color="secondary">{t("entry.draft.restored")}</Text>
          <Button
            size={size}
            view="flat"
            onClick={() => {
              write(null);
              setDraft({ ...draft, restored: null });
            }}
          >
            {t("entry.draft.clear")}
          </Button>
        </Flex>
      )}
    </EntryForm>
  );
};

const EditEntry = ({ entry }) => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const pane = useEntryPane();
  const workspace = useContext(WorkspaceContext);
  const update = useStoreActions((actions) => actions.nedraModels.passwords.update);
  const folders = useWritableFolders(entry.owner_id);
  const [saved] = useState(() => toForm(entry));
  const { edits } = workspace.current;
  return (
    <EntryForm
      initial={edits.get(entry.id) ?? saved}
      saved={saved}
      focus={pane.focus}
      folders={folders}
      folderLocked={entry.access !== "owner"}
      onChange={(form) => {
        if (sameForm(form, saved)) edits.delete(entry.id);
        else edits.set(entry.id, form);
      }}
      onSubmit={async (payload) => {
        await update({
          password: {
            password_name: entry.password_name,
            username: entry.username ?? null,
            password_value: entry.password_value,
            description: entry.description ?? null,
          },
          new_password: payload,
        });
        edits.delete(entry.id);
        notify(
          t(
            payload.kind === "note"
              ? "vault.messages.noteUpdated"
              : "vault.messages.passwordUpdated"
          ),
          { theme: "success" }
        );
        pane.finish(entry.id);
      }}
    />
  );
};

const EntryPane = ({ folder, findings }) => {
  const { t } = useTranslation();
  const { compact, size } = useShell();
  const pane = useEntryPane();
  const { passwords, loaded, error } = useStoreState((state) => state.nedraModels.passwords);
  const get = useStoreActions((actions) => actions.nedraModels.passwords.get);
  const entry = passwords.find((item) => String(item.id) === pane.entry);
  const shown = useRef(null);
  const gone = !entry && shown.current !== null && shown.current === pane.entry;

  useEffect(() => {
    if (entry) shown.current = pane.entry;
    else if (gone) {
      // The open entry was moved to the trash: return to the list.
      shown.current = null;
      pane.close();
    }
  }, [entry, gone, pane]);

  if (pane.entry === "new")
    return (
      <Frame
        key="new"
        maxWidth={FORM_WIDTH}
        title={t("entry.title.new")}
        dock={<BackButton onClick={pane.close} />}
        actions={
          !compact && (
            <Button
              size={size}
              view="flat-secondary"
              aria-label={t("common.actions.close")}
              onClick={pane.close}
            >
              <Icon data={Xmark} />
            </Button>
          )
        }
      >
        <NewEntry folder={folder} />
      </Frame>
    );

  if (!entry) {
    if (error && !loaded)
      return (
        <Box padding="spacing-4">
          <Failure message={error} onRetry={get} />
        </Box>
      );
    if (gone) return null;
    return loaded ? <MissingEntry /> : <Loading />;
  }
  const back = <BackButton onClick={pane.close} />;
  const allowed =
    (pane.view === "edit" && canActOnEntry(entry)) ||
    (pane.view === "access" && entry.access === "owner") ||
    (pane.view === "history" && entry.kind !== "note");
  const views = {
    edit: [t("entry.title.edit"), EditEntry],
    access: [t("sharing.manage"), EntryAccess],
    history: [t("entry.history.title"), EntryHistory],
  };
  const [title, Content] = (allowed && views[pane.view]) || [];
  if (Content && (compact || pane.view === "edit"))
    return (
      <Frame
        key={`${entry.id}-${pane.view}`}
        title={title}
        subtitle={entry.password_name}
        onBack={pane.close}
        dock={back}
        maxWidth={FORM_WIDTH}
      >
        <Content entry={entry} />
      </Frame>
    );
  return (
    <Frame
      key={entry.id}
      view={pane.view}
      title={entry.password_name}
      dock={
        <Dock>
          <Button size={size} width="max" view="flat-secondary" onClick={pane.close}>
            <Icon data={ArrowLeft} />
            {t("navigation.back")}
          </Button>
          {canActOnEntry(entry) && (
            <Button size={size} width="max" onClick={() => pane.openView(entry.id, "edit")}>
              <Icon data={Pencil} />
              {t("common.actions.edit")}
            </Button>
          )}
        </Dock>
      }
      actions={
        <Flex gap="spacing-1" flexShrink={0}>
          {!compact && canActOnEntry(entry) && (
            <Button size={size} onClick={() => pane.openView(entry.id, "edit")}>
              <Icon data={Pencil} />
              {t("common.actions.edit")}
            </Button>
          )}
          <EntryMenu
            entry={entry}
            trigger={
              <Button
                size={size}
                view="flat-secondary"
                title={t("common.actions.more")}
                aria-label={t("vault.context.actions", { name: entry.password_name })}
              >
                <Icon data={EllipsisVertical} />
              </Button>
            }
          />
          {!compact && (
            <Button
              size={size}
              view="flat-secondary"
              aria-label={t("common.actions.close")}
              onClick={pane.close}
            >
              <Icon data={Xmark} />
            </Button>
          )}
        </Flex>
      }
    >
      <EntryView
        entry={entry}
        finding={findings?.find((finding) => finding.entry.id === entry.id)}
        task={
          Content && (
            <SideTask key={pane.view} title={title} onClose={pane.close}>
              <Content entry={entry} />
            </SideTask>
          )
        }
      />
    </Frame>
  );
};

export default EntryPane;
