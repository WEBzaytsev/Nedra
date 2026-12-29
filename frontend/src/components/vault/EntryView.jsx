import { useContext, useState } from "react";
import { ArrowUpRightFromSquare, Clock, Copy, Eye, EyeSlash, PersonPlus } from "@gravity-ui/icons";
import { Alert, Button, Flex, Icon, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import AppLink from "../AppLink";
import useEntryActions from "../../hooks/useEntryActions";
import useEntryPane from "../../hooks/useEntryPane";
import useShell from "../../hooks/useShell";
import { WorkspaceContext } from "../../hooks/WorkspaceContext";
import { canActOnEntry } from "../../lib/entrySelection";
import AttachmentsSection from "./AttachmentsSection";
import { AccessSummary, EntryColumns } from "./EntrySide";
import StrengthBar from "./StrengthBar";
import TotpCell from "./TotpCell";

const FIELD_GRID = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
  gap: "var(--g-spacing-5) var(--g-spacing-6)",
};

const Field = ({ label, children }) => (
  <Flex direction="column" gap="spacing-1" minWidth="0">
    <Text color="secondary">{label}</Text>
    {children}
  </Flex>
);

const Value = ({ label, value, hidden = false, mono = false, onCopy, copyLabel, children }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [revealed, setRevealed] = useState(false);
  const revealLabel = `${t(revealed ? "passwordField.hide" : "passwordField.show")}: ${label}`;
  return (
    <Field label={label}>
      <Flex gap="spacing-1" alignItems="center" minWidth="0">
        <Flex flexGrow={1} minWidth="0">
          <Text
            variant={mono ? "code-2" : "body-2"}
            whiteSpace="break-spaces"
            wordBreak={mono ? "break-all" : "break-word"}
          >
            {hidden && !revealed ? "••••••••••••" : value}
          </Text>
        </Flex>
        {hidden && (
          <Button
            size={size}
            view="flat-secondary"
            title={revealLabel}
            aria-label={revealLabel}
            onClick={() => setRevealed(!revealed)}
          >
            <Icon data={revealed ? EyeSlash : Eye} />
          </Button>
        )}
        <Button
          size={size}
          view="flat-secondary"
          title={copyLabel}
          aria-label={copyLabel}
          onClick={() => onCopy(value)}
        >
          <Icon data={Copy} />
        </Button>
      </Flex>
      {children}
    </Field>
  );
};

const CheckAlert = ({ finding }) => {
  const { t } = useTranslation();
  const pane = useEntryPane();
  const { state } = useLocation();
  const { entry, weak, sharedWith, stale } = finding;
  const { size } = useShell();
  return (
    <Alert
      theme="warning"
      message={
        <Flex direction="column" gap="spacing-1">
          {weak && <Text>{t("check.weak")}</Text>}
          {sharedWith.length > 0 && (
            <Text wordBreak="break-word">
              {t("check.shared")}{" "}
              {sharedWith.map((other, index) => (
                <span key={other.id}>
                  {index > 0 && ", "}
                  <AppLink to={`?entry=${other.id}`} replace state={state}>
                    {other.password_name}
                  </AppLink>
                </span>
              ))}
            </Text>
          )}
          {stale && <Text>{t("check.stale")}</Text>}
        </Flex>
      }
      actions={
        canActOnEntry(entry) && (
          <Flex>
            <Button size={size} onClick={() => pane.openView(entry.id, "edit", "password")}>
              {t("check.change")}
            </Button>
          </Flex>
        )
      }
    />
  );
};

const EntryView = ({ entry, finding, task }) => {
  const { t, i18n } = useTranslation();
  const { size } = useShell();
  const pane = useEntryPane();
  const actions = useEntryActions();
  const workspace = useContext(WorkspaceContext);
  const [hasEdits, setHasEdits] = useState(() => workspace.current.edits.has(entry.id));
  const note = entry.kind === "note";
  const writable = canActOnEntry(entry);
  const copyValue = (label) => t("vault.browser.copyValue", { label });
  const side = task || (
    <>
      {entry.folder && (
        <Field label={t("common.fields.folder")}>
          <Text variant="body-2" wordBreak="break-word">
            {entry.folder_id ? (
              <AppLink to={`/folders/${entry.folder_id}`}>{entry.folder}</AppLink>
            ) : (
              entry.folder
            )}
          </Text>
        </Field>
      )}
      {entry.tags?.length > 0 && (
        <Field label={t("common.fields.tags")}>
          <Text variant="body-2" wordBreak="break-word">
            {entry.tags.join(", ")}
          </Text>
        </Field>
      )}
      <Field label={t("access.title")}>
        {entry.access === "owner" ? (
          <Flex direction="column" gap="spacing-3" minWidth="0">
            <AccessSummary entryId={entry.id} folderId={entry.folder_id} />
            <Flex>
              <Button size={size} onClick={() => pane.openView(entry.id, "access")}>
                <Icon data={PersonPlus} />
                {t("sharing.manage")}
              </Button>
            </Flex>
          </Flex>
        ) : (
          <Text wordBreak="break-word">
            {t(entry.access === "read" ? "entry.sharedRead" : "entry.sharedWrite", {
              name: entry.owner_username,
            })}
          </Text>
        )}
      </Field>
      <Field label={t("vault.columns.updated")}>
        <Text>
          {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(entry.updated))}
        </Text>
      </Field>
      {!note && entry.password_history?.length > 0 && (
        <Flex>
          <Button size={size} onClick={() => pane.openView(entry.id, "history")}>
            <Icon data={Clock} />
            {t("entry.history.title")}
          </Button>
        </Flex>
      )}
    </>
  );
  return (
    <Flex direction="column" gap="spacing-5" minWidth="0">
      {hasEdits && (
        <Alert
          theme="info"
          message={t("entry.edits.kept")}
          layout="vertical"
          actions={
            <Flex gap="spacing-2" wrap="wrap">
              <Button size={size} onClick={() => pane.openView(entry.id, "edit")}>
                {t("entry.edits.continue")}
              </Button>
              <Button
                size={size}
                view="flat"
                onClick={() => {
                  workspace.current.edits.delete(entry.id);
                  setHasEdits(false);
                }}
              >
                {t("entry.edits.discard")}
              </Button>
            </Flex>
          }
        />
      )}
      {finding && <CheckAlert finding={finding} />}
      <EntryColumns side={side}>
        <div style={FIELD_GRID}>
          {!note && entry.username && (
            <Value
              label={t("common.fields.usernameEmail")}
              value={entry.username}
              copyLabel={t("vault.columns.copyUsername")}
              onCopy={actions.copy}
            />
          )}
          <Value
            label={t(note ? "entry.labels.note" : "common.fields.password")}
            value={entry.password_value}
            hidden
            mono={!note}
            copyLabel={t(note ? "vault.browser.copyNote" : "vault.columns.copyPassword")}
            onCopy={actions.copy}
          >
            {!note && <StrengthBar password={entry.password_value} />}
          </Value>
          {entry.totp_secret && (
            <Field label={t("entry.labels.twoFactor")}>
              <Flex>
                <TotpCell secret={entry.totp_secret} onCopy={actions.copy} />
              </Flex>
            </Field>
          )}
          {entry.url && (
            <Field label={t("entry.labels.website")}>
              <Flex gap="spacing-1" alignItems="center" minWidth="0">
                <Flex flexGrow={1} minWidth="0">
                  <Text variant="body-2" wordBreak="break-all">
                    {entry.url}
                  </Text>
                </Flex>
                <Button
                  size={size}
                  view="flat-secondary"
                  title={t("vault.columns.openWebsite")}
                  aria-label={t("vault.columns.openWebsite")}
                  onClick={() => actions.openWebsite(entry)}
                >
                  <Icon data={ArrowUpRightFromSquare} />
                </Button>
                <Button
                  size={size}
                  view="flat-secondary"
                  title={copyValue(t("entry.labels.website"))}
                  aria-label={copyValue(t("entry.labels.website"))}
                  onClick={() => actions.copy(entry.url)}
                >
                  <Icon data={Copy} />
                </Button>
              </Flex>
            </Field>
          )}
          {entry.custom_fields?.map((field, index) => (
            <Value
              key={`${field.label}-${index}`}
              label={field.label}
              value={field.value}
              hidden={field.hidden}
              mono
              copyLabel={copyValue(field.label)}
              onCopy={actions.copy}
            />
          ))}
        </div>
        {entry.description && (
          <Field label={t("entry.labels.notes")}>
            <Text variant="body-2" whiteSpace="break-spaces" wordBreak="break-word">
              {entry.description}
            </Text>
          </Field>
        )}
        {(writable || entry.attachment_count > 0) && (
          <Field label={t("entry.labels.attachments")}>
            <AttachmentsSection passwordName={entry.password_name} readOnly={!writable} />
          </Field>
        )}
      </EntryColumns>
    </Flex>
  );
};

export default EntryView;
