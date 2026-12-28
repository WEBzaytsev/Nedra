import { useState } from "react";
import { Calendar, Plus, TrashBin } from "@gravity-ui/icons";
import { Button, Flex, Icon, Select, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";
import {
  isInvalidExpiry,
  toLocalExpiry,
  toPersistedExpiry,
  toUtcExpiry,
} from "../../lib/accessExpiry";
import ExpiryField from "./ExpiryField";

const expiryDate = (value) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);

const PermissionSelect = ({ value, onUpdate, disabled, label }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  return (
    <div style={{ flex: "0 1 200px", minWidth: 0 }}>
      <Select
        size={size}
        width="max"
        aria-label={label}
        value={[value]}
        disabled={disabled}
        options={[
          { value: "read", content: t("sharing.read") },
          { value: "write", content: t("sharing.readWrite") },
        ]}
        onUpdate={([next]) => next && next !== value && onUpdate(next)}
      />
    </div>
  );
};

const AccessRow = ({ item, busy, onSave, onRevoke }) => {
  const { t, i18n } = useTranslation();
  const { size } = useShell();
  const [expiry, setExpiry] = useState(null);
  const invalid = expiry !== null && isInvalidExpiry(expiry);
  const expiryLabel = item.expiresAt
    ? t(item.expired ? "access.expiredAt" : "access.until", {
        when: expiryDate(item.expiresAt).toLocaleString(i18n.resolvedLanguage, {
          dateStyle: "medium",
          timeStyle: "short",
        }),
      })
    : null;
  return (
    <Flex role="listitem" direction="column" gap="spacing-3" minWidth="0">
      <Flex gap="spacing-2" alignItems="center" wrap="wrap" minWidth="0">
        <Flex direction="column" flexGrow={1} flexBasis="160px" minWidth="0">
          <Text wordBreak="break-word">{item.name}</Text>
          {(item.hint || expiryLabel) && (
            <Text color={item.expired ? "danger" : "secondary"}>
              {[item.hint, expiryLabel].filter(Boolean).join(" · ")}
            </Text>
          )}
        </Flex>
        <Flex gap="spacing-1" alignItems="center" minWidth="0" flexBasis="280px" flexShrink={1}>
          <PermissionSelect
            value={item.permission}
            label={`${t("sharing.permission")}: ${item.name}`}
            disabled={busy}
            onUpdate={(permission) => onSave(item, permission, item.expiresAt ?? null)}
          />
          <Button
            size={size}
            view="flat-secondary"
            title={t("access.changeExpiry")}
            aria-label={`${t("access.changeExpiry")}: ${item.name}`}
            aria-expanded={expiry !== null}
            onClick={() => setExpiry(expiry === null ? toLocalExpiry(item.expiresAt) : null)}
          >
            <Icon data={Calendar} />
          </Button>
          <Button
            size={size}
            view="flat-danger"
            title={t("sharing.revoke")}
            aria-label={`${t("sharing.revoke")}: ${item.name}`}
            disabled={busy}
            onClick={() => onRevoke(item)}
          >
            <Icon data={TrashBin} />
          </Button>
        </Flex>
      </Flex>
      {expiry !== null && (
        <Flex direction="column" gap="spacing-3" minWidth="0">
          <ExpiryField value={expiry} onUpdate={setExpiry} disabled={busy} invalid={invalid} />
          <Flex>
            <Button
              size={size}
              disabled={busy || invalid}
              onClick={async () => {
                if (await onSave(item, item.permission, toPersistedExpiry(expiry, item.expiresAt)))
                  setExpiry(null);
              }}
            >
              {t("common.actions.save")}
            </Button>
          </Flex>
        </Flex>
      )}
    </Flex>
  );
};

// One access editor for entries, folders and a user's folders.
// items: {key, name, hint?, permission, expiresAt, expired}; targets: {value, content}.
// instant: choosing a target adds it at once with read access.
const AccessList = ({
  items,
  targets,
  targetLabel,
  emptyText,
  busy,
  instant = false,
  onSave,
  onRevoke,
  onAdd,
}) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [target, setTarget] = useState("");
  const [permission, setPermission] = useState("read");
  const [expiry, setExpiry] = useState(null);
  const invalid = expiry !== null && isInvalidExpiry(expiry);
  const add = async () => {
    if (await onAdd(target, permission, toUtcExpiry(expiry ?? ""))) {
      setTarget("");
      setExpiry(null);
    }
  };
  return (
    <Flex direction="column" gap="spacing-5" minWidth="0">
      {items.length === 0 ? (
        emptyText && <Text color="secondary">{emptyText}</Text>
      ) : (
        <Flex role="list" direction="column" gap="spacing-3" minWidth="0">
          {items.map((item) => (
            <AccessRow key={item.key} item={item} busy={busy} onSave={onSave} onRevoke={onRevoke} />
          ))}
        </Flex>
      )}
      {targets.length > 0 && (
        <Flex direction="column" gap="spacing-3" minWidth="0">
          <Flex gap="spacing-2" wrap="wrap" minWidth="0">
            <Flex flexGrow={1} flexBasis="200px" minWidth="0">
              <Select
                size={size}
                width="max"
                filterable={targets.length > 8}
                aria-label={targetLabel}
                placeholder={targetLabel}
                value={target ? [target] : []}
                options={targets}
                disabled={busy}
                onUpdate={([value = ""]) =>
                  instant ? onAdd(value, "read", null) : setTarget(value)
                }
              />
            </Flex>
            {!instant && (
              <PermissionSelect
                value={permission}
                label={t("sharing.permission")}
                disabled={busy}
                onUpdate={setPermission}
              />
            )}
          </Flex>
          {expiry !== null && (
            <ExpiryField value={expiry} onUpdate={setExpiry} disabled={busy} invalid={invalid} />
          )}
          {!instant && (
            <Flex gap="spacing-2" wrap="wrap">
              <Button
                size={size}
                disabled={!target || busy || invalid}
                loading={busy}
                onClick={add}
              >
                <Icon data={Plus} />
                {t("access.grant")}
              </Button>
              {expiry === null && (
                <Button size={size} view="flat-secondary" onClick={() => setExpiry("")}>
                  <Icon data={Calendar} />
                  {t("access.limit")}
                </Button>
              )}
            </Flex>
          )}
        </Flex>
      )}
    </Flex>
  );
};

export default AccessList;
