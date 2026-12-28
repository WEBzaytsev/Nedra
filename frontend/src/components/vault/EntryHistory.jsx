import { useState } from "react";
import { ArrowRotateLeft, Copy, Eye, EyeSlash } from "@gravity-ui/icons";
import { Button, Flex, Icon, Text } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { useTranslation } from "react-i18next";

import useClipboard from "../../hooks/useClipboard";
import { useNotify } from "../../hooks/useNotify";
import useShell from "../../hooks/useShell";
import { canActOnEntry } from "../../lib/entrySelection";
import {
  HISTORY_LIMIT,
  historyDuration,
  historyTimeline,
  reusePayload,
} from "../../lib/passwordHistory";

const HistoryRow = ({ row, onCopy, onReuse }) => {
  const { t, i18n } = useTranslation();
  const { size } = useShell();
  const [revealed, setRevealed] = useState(false);
  const when = (date) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  const duration = historyDuration(row.since, row.current ? new Date() : row.until);
  const durationText =
    duration &&
    (duration.lessThanDay
      ? t("entry.history.lessThanDay")
      : t(`entry.history.duration.${duration.unit}`, { count: duration.count }));
  const status = row.current
    ? row.since
      ? t("entry.history.currentSince", { when: when(row.since) })
      : t("entry.history.current")
    : row.until
      ? t("entry.history.replaced", { when: when(row.until) })
      : t("entry.history.previous");
  return (
    <Flex role="listitem" direction="column" gap="spacing-1" minWidth="0">
      <Flex gap="spacing-1" alignItems="center" minWidth="0">
        <Flex minWidth="0" flexGrow={1}>
          <Text as="code" variant="code-2" whiteSpace="break-spaces" wordBreak="break-all">
            {revealed ? row.value : "••••••••••••"}
          </Text>
        </Flex>
        <Button
          size={size}
          view="flat-secondary"
          title={t(revealed ? "passwordField.hide" : "passwordField.show")}
          aria-label={t(revealed ? "passwordField.hide" : "passwordField.show")}
          onClick={() => setRevealed(!revealed)}
        >
          <Icon data={revealed ? EyeSlash : Eye} />
        </Button>
        <Button
          size={size}
          view="flat-secondary"
          title={t("vault.columns.copyPassword")}
          aria-label={t("vault.columns.copyPassword")}
          onClick={() => onCopy(row.value)}
        >
          <Icon data={Copy} />
        </Button>
      </Flex>
      <Text color="secondary">
        {[
          status,
          durationText && t("entry.history.usedFor", { duration: durationText }),
          row.sameAsCurrent && t("entry.history.matchesCurrent"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {onReuse && !row.current && !row.sameAsCurrent && (
        <Flex>
          <Button size={size} view="outlined" onClick={() => onReuse(row)}>
            <Icon data={ArrowRotateLeft} />
            {t("entry.history.useAgain")}
          </Button>
        </Flex>
      )}
    </Flex>
  );
};

const EntryHistory = ({ entry }) => {
  const { t } = useTranslation();
  const copy = useClipboard();
  const { notify } = useNotify();
  const reuseHistory = useStoreActions((actions) => actions.nedraModels.passwords.reuseHistory);
  const [busy, setBusy] = useState(false);
  const reuse = async (row) => {
    if (busy) return;
    setBusy(true);
    try {
      await reuseHistory(reusePayload(entry, row));
      notify(t("vault.messages.passwordUpdated"), { theme: "success" });
    } catch (error) {
      notify(error.message, { theme: "danger" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Flex direction="column" gap="spacing-5" minWidth="0">
      <Flex role="list" direction="column" gap="spacing-5" minWidth="0">
        {historyTimeline(entry).map((row) => (
          <HistoryRow
            key={row.key}
            row={row}
            onCopy={copy}
            onReuse={canActOnEntry(entry) ? reuse : undefined}
          />
        ))}
      </Flex>
      <Text color="secondary">{t("entry.history.retention", { count: HISTORY_LIMIT })}</Text>
    </Flex>
  );
};

export default EntryHistory;
