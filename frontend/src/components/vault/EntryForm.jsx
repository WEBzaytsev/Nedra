import { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeSlash, MagicWand, Plus, TrashBin } from "@gravity-ui/icons";
import {
  Alert,
  Button,
  Flex,
  Icon,
  SegmentedRadioGroup,
  Select,
  Text,
  TextArea,
  TextInput,
} from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";
import { sameForm, toPayload } from "../../lib/entryForm";
import { generatePassword } from "../../lib/passwordGenerator";
import Dock from "../layout/Dock";
import PasswordField from "../PasswordField";
import { EntryColumns } from "./EntrySide";
import NewEntryAccess from "./NewEntryAccess";
import PasswordGenerator from "./PasswordGenerator";
import StrengthBar from "./StrengthBar";

const PLAIN_TEXT = { spellCheck: false, autoCorrect: "off", autoCapitalize: "none" };

// The control gets its id from here, so an error message does not become a part of its name.
const Labeled = ({ label, control: Control, ...props }) => {
  const id = useId();
  return (
    <Flex direction="column" gap="spacing-1" minWidth="0">
      <Text as="label" htmlFor={id}>
        {label}
      </Text>
      <Control id={id} {...props} />
    </Flex>
  );
};

const CustomField = ({ field, onChange, onRemove }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const hideLabel = t(field.hidden ? "entry.actions.valueHidden" : "entry.actions.hideValue");
  return (
    <Flex gap="spacing-2" alignItems="flex-end" minWidth="0">
      <Flex direction={{ xs: "column", s: "row" }} gap="spacing-2" flexGrow={1} minWidth="0">
        <Flex as="label" direction="column" gap="spacing-1" minWidth="0" flexGrow={1}>
          <Text>{t("entry.labels.label")}</Text>
          <TextInput
            size={size}
            value={field.label}
            autoFocus={!field.label}
            placeholder={t("entry.placeholders.customLabel")}
            onUpdate={(label) => onChange({ ...field, label })}
          />
        </Flex>
        <Flex as="label" direction="column" gap="spacing-1" minWidth="0" flexGrow={1}>
          <Text>{t("entry.labels.value")}</Text>
          <TextInput
            size={size}
            type={field.hidden ? "password" : "text"}
            value={field.value}
            autoComplete="off"
            controlProps={PLAIN_TEXT}
            onUpdate={(value) => onChange({ ...field, value })}
          />
        </Flex>
      </Flex>
      <Button
        size={size}
        view="flat-secondary"
        title={hideLabel}
        aria-label={hideLabel}
        aria-pressed={field.hidden}
        onClick={() => onChange({ ...field, hidden: !field.hidden })}
      >
        <Icon data={field.hidden ? EyeSlash : Eye} />
      </Button>
      <Button
        size={size}
        view="flat-danger"
        title={t("entry.actions.removeField")}
        aria-label={t("entry.actions.removeField")}
        onClick={onRemove}
      >
        <Icon data={TrashBin} />
      </Button>
    </Flex>
  );
};

// `initial` is what the form starts with, `saved` is what is stored now (null for a new entry).
const EntryForm = ({
  initial,
  saved = null,
  focus,
  folders,
  folderLocked = false,
  onChange,
  onSubmit,
  children,
}) => {
  const { t } = useTranslation();
  const { size, compact } = useShell();
  const [form, setForm] = useState(initial);
  const [extras, setExtras] = useState(
    () => new Set(["totp_secret", "description"].filter((field) => initial[field].trim() !== ""))
  );
  const [showPassword, setShowPassword] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [replaced, setReplaced] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const nameInput = useRef(null);
  const valueInput = useRef(null);
  const note = form.kind === "note";

  useEffect(() => {
    (focus === "password" ? valueInput : nameInput).current?.focus();
  }, [focus]);

  const change = (patch) => {
    const next = { ...form, ...patch };
    setForm(next);
    setErrors({});
    setSubmitError("");
    onChange(next);
  };
  const setPassword = (value) => {
    if (form.password_value && replaced === null) setReplaced(form.password_value);
    setShowPassword(true);
    change({ password_value: value });
  };
  const text = (field) => ({
    size,
    value: form[field],
    onUpdate: (value) => change({ [field]: value }),
  });
  const setCustom = (custom_fields) => change({ custom_fields });

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const missing = {
      name: !form.password_name.trim() && t("entry.validation.nameRequired"),
      value:
        !form.password_value.trim() &&
        t(note ? "entry.validation.noteRequired" : "entry.validation.passwordRequired"),
    };
    if (missing.name || missing.value) {
      setErrors(missing);
      (missing.name ? nameInput : valueInput).current?.focus();
      return;
    }
    setBusy(true);
    setSubmitError("");
    try {
      await onSubmit(toPayload(form), form.shares);
    } catch (error) {
      setSubmitError(error.message || t("errors.generic"));
      setBusy(false);
    }
  };

  const invalid = (message) => ({
    validationState: message ? "invalid" : undefined,
    errorMessage: message || undefined,
  });
  const folderOptions = folders.map((folder) => ({
    value: String(folder.id),
    content: folder.name,
  }));
  const knownFolder = folders.some((folder) => folder.id === form.folder_id);
  if (form.folder && !knownFolder) folderOptions.push({ value: "current", content: form.folder });
  const folderValue = knownFolder ? [String(form.folder_id)] : form.folder ? ["current"] : [];
  const available = [
    !note && ["totp_secret", "entry.labels.twoFactor"],
    !note && ["description", "entry.labels.notes"],
  ].filter((extra) => extra && !extras.has(extra[0]));

  const side = (
    <>
      <Flex direction="column" gap="spacing-1" minWidth="0">
        <Text>{t("common.fields.folder")}</Text>
        <Select
          size={size}
          width="max"
          value={folderValue}
          options={folderOptions}
          filterable={folderOptions.length > 8}
          hasClear
          disabled={folderLocked}
          placeholder={t("vault.bulk.noFolder")}
          aria-label={t("common.fields.folder")}
          onUpdate={([value]) => {
            const folder = folders.find((item) => String(item.id) === value);
            change({ folder: folder?.name ?? "", folder_id: folder?.id ?? null });
          }}
        />
      </Flex>
      {!saved && (
        <Flex
          direction="column"
          gap="spacing-2"
          minWidth="0"
          role="group"
          aria-label={t("access.title")}
        >
          <Text>{t("access.title")}</Text>
          <NewEntryAccess
            folderId={form.folder_id}
            shares={form.shares}
            onChange={(shares) => change({ shares })}
            busy={busy}
          />
        </Flex>
      )}
      <Labeled
        label={t("common.fields.tags")}
        control={TextInput}
        {...text("tags")}
        placeholder={t("entry.placeholders.tags")}
      />
    </>
  );

  return (
    <Flex
      as="form"
      id={formId}
      direction="column"
      gap="spacing-5"
      minWidth="0"
      noValidate
      onSubmit={submit}
    >
      {children}
      <EntryColumns side={side}>
        {!saved && (
          <SegmentedRadioGroup
            size={size}
            name="entry-kind"
            aria-label={t("entry.labels.kind")}
            value={form.kind}
            onUpdate={(kind) => change({ kind })}
            options={[
              { value: "login", content: t("entry.kind.login") },
              { value: "note", content: t("entry.kind.note") },
            ]}
          />
        )}
        <Labeled
          label={t("common.fields.name")}
          control={TextInput}
          {...text("password_name")}
          {...invalid(errors.name)}
          controlRef={nameInput}
          controlProps={{ maxLength: 255 }}
        />
        {note ? (
          <Labeled
            label={t("entry.labels.note")}
            control={TextArea}
            {...text("password_value")}
            {...invalid(errors.value)}
            controlRef={valueInput}
            minRows={6}
            maxRows={16}
            autoComplete="off"
            controlProps={{ spellCheck: false }}
          />
        ) : (
          <>
            <Labeled
              label={t("entry.labels.username")}
              control={TextInput}
              {...text("username")}
              autoComplete="off"
              controlProps={PLAIN_TEXT}
            />
            <Flex direction="column" gap="spacing-2" minWidth="0">
              <PasswordField
                label={t("common.fields.password")}
                size={size}
                value={form.password_value}
                onUpdate={(value) => {
                  change({ password_value: value });
                  setReplaced(null);
                }}
                {...invalid(errors.value)}
                controlRef={valueInput}
                autoComplete="new-password"
                show={showPassword}
                onToggleShow={() => setShowPassword(!showPassword)}
                adornment={
                  <Button
                    size={size}
                    view="flat-secondary"
                    selected={generating}
                    aria-expanded={generating}
                    title={t("entry.actions.generatePassword")}
                    aria-label={t("entry.actions.generatePassword")}
                    onClick={() => {
                      if (!generating && !form.password_value) setPassword(generatePassword());
                      setGenerating(!generating);
                    }}
                  >
                    <Icon data={MagicWand} />
                  </Button>
                }
              />
              <StrengthBar password={form.password_value} />
              {generating && (
                <PasswordGenerator
                  onGenerate={setPassword}
                  onUndo={
                    replaced === null
                      ? undefined
                      : () => {
                          change({ password_value: replaced });
                          setReplaced(null);
                        }
                  }
                />
              )}
            </Flex>
            <Labeled
              label={t("entry.labels.website")}
              control={TextInput}
              {...text("url")}
              type="url"
              placeholder="example.com"
              controlProps={PLAIN_TEXT}
            />
          </>
        )}
        {!note && extras.has("totp_secret") && (
          <PasswordField
            label={t("entry.labels.twoFactorSecret")}
            size={size}
            value={form.totp_secret}
            onUpdate={(value) => change({ totp_secret: value })}
            autoComplete="off"
            note={t("entry.help.twoFactor")}
          />
        )}
        {!note && extras.has("description") && (
          <Labeled
            label={t("entry.labels.notes")}
            control={TextArea}
            {...text("description")}
            minRows={2}
            maxRows={8}
          />
        )}
        {form.custom_fields.map((field, index) => (
          <CustomField
            key={index}
            field={field}
            onChange={(next) =>
              setCustom(form.custom_fields.map((item, at) => (at === index ? next : item)))
            }
            onRemove={() => setCustom(form.custom_fields.filter((_, at) => at !== index))}
          />
        ))}
        <Flex gap="spacing-2" wrap="wrap">
          {available.map(([field, labelKey]) => (
            <Button
              key={field}
              size={size}
              view="flat-secondary"
              onClick={() => setExtras(new Set([...extras, field]))}
            >
              <Icon data={Plus} />
              {t(labelKey)}
            </Button>
          ))}
          <Button
            size={size}
            view="flat-secondary"
            onClick={() =>
              setCustom([...form.custom_fields, { label: "", value: "", hidden: false }])
            }
          >
            <Icon data={Plus} />
            {t("entry.actions.addField")}
          </Button>
        </Flex>
        {submitError && (
          <div role="alert">
            <Alert theme="danger" message={submitError} />
          </div>
        )}
        <Dock>
          <Button
            type="submit"
            form={formId}
            size={size}
            view="action"
            width={compact ? "max" : undefined}
            loading={busy}
            disabled={Boolean(saved) && sameForm(form, saved)}
          >
            {t(saved ? "common.actions.save" : "common.actions.create")}
          </Button>
        </Dock>
      </EntryColumns>
    </Flex>
  );
};

export default EntryForm;
