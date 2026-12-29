import { useEffect, useRef, useState } from "react";
import { FileArrowUp } from "@gravity-ui/icons";
import { Alert, Button, Flex, Icon, RadioGroup, Text, useFileInput } from "@gravity-ui/uikit";
import { useStoreActions } from "easy-peasy";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { useNotify } from "../../hooks/useNotify";
import useShell from "../../hooks/useShell";
import { IS_DESKTOP, chooseBackup } from "../../platform";
import { Section } from "../layout/Page";
import PasswordField from "../PasswordField";

const ReportedRows = ({ rows = [], count, titleKey, warning = false }) => {
  const { t } = useTranslation();
  const hidden = count - rows.length;
  return (
    <Flex direction="column" gap="spacing-3" minWidth="0">
      <Text as="div" color="secondary" wordBreak="break-word">
        <Text as="strong" color={warning ? "warning" : "primary"}>
          {count}
        </Text>{" "}
        {t(titleKey, { count })}
      </Text>
      <Flex direction="column" gap="spacing-2" minWidth="0">
        {rows.map((row) => (
          <Flex
            direction={{ xs: "column", m: "row" }}
            gap="spacing-2"
            minWidth="0"
            paddingBlock="spacing-2"
            justifyContent="space-between"
            key={row.where}
          >
            {row.where}
            {row.name ? ` (${row.name})` : ""}: {row.reason}
          </Flex>
        ))}
        {hidden > 0 && (
          <Flex
            direction={{ xs: "column", m: "row" }}
            gap="spacing-2"
            minWidth="0"
            paddingBlock="spacing-2"
            justifyContent="space-between"
          >
            {t("importDialog.andMore", { count: hidden })}
          </Flex>
        )}
      </Flex>
    </Flex>
  );
};

const restoredExtras = (result, t) =>
  [
    result.trashed > 0 && t("importDialog.restoredExtras.trash", { count: result.trashed }),
    result.attachments > 0 &&
      t("importDialog.restoredExtras.attachments", { count: result.attachments }),
    result.grants_restored > 0 &&
      t("importDialog.restoredExtras.grants", { count: result.grants_restored }),
    result.settings_restored && t("importDialog.restoredExtras.settings"),
  ].filter(Boolean);

const ImportResult = ({ result }) => {
  const { t } = useTranslation();
  const extras = restoredExtras(result, t);
  if (result.total === 0 && !result.ignored && extras.length === 0) {
    return (
      <Text as="div" color="secondary" wordBreak="break-word">
        {t("importDialog.noPasswords")}
      </Text>
    );
  }
  return (
    <Flex direction="column" gap="spacing-3" minWidth="0">
      {result.imported > 0 && (
        <Text as="div" color="secondary" wordBreak="break-word">
          <Trans
            i18nKey="importDialog.imported"
            count={result.imported}
            values={{ count: result.imported }}
            components={{ strong: <Text as="strong" /> }}
          />
        </Text>
      )}
      {result.overwritten > 0 && (
        <Text as="div" color="secondary" wordBreak="break-word">
          <Trans
            i18nKey="importDialog.overwritten"
            count={result.overwritten}
            values={{ count: result.overwritten }}
            components={{ strong: <Text as="strong" /> }}
          />
        </Text>
      )}
      {extras.length > 0 && (
        <Text as="div" color="secondary" wordBreak="break-word">
          {t("importDialog.alsoRestored", { items: extras.join(", ") })}
        </Text>
      )}
      {result.skipped > 0 && (
        <Text as="div" color="secondary" wordBreak="break-word">
          <Trans
            i18nKey="importDialog.skipped"
            count={result.skipped}
            values={{ count: result.skipped }}
            components={{ strong: <Text as="strong" /> }}
          />
        </Text>
      )}
      {result.renamed > 0 && (
        <ReportedRows
          rows={result.renamed_rows}
          count={result.renamed}
          titleKey="importDialog.renamed"
        />
      )}
      {result.ignored > 0 && (
        <ReportedRows
          rows={result.ignored_rows}
          count={result.ignored}
          titleKey="importDialog.ignored"
          warning
        />
      )}
    </Flex>
  );
};

const Backup = () => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const { size } = useShell();
  const backup = useStoreActions((actions) => actions.nedraModels.passwords.backup);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  const submit = async (event) => {
    event.preventDefault();
    if (controller.current || !password) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    try {
      const saved = await backup({ masterPassword: password, signal: request.signal });
      if (!saved) return;
      setPassword("");
      notify(t("backup.done"), { theme: "success" });
    } catch (requestError) {
      if (!request.signal.aborted) setError(requestError.message);
    } finally {
      controller.current = null;
      setBusy(false);
    }
  };

  return (
    <Flex as="form" direction="column" gap="spacing-4" minWidth="0" onSubmit={submit}>
      <PasswordField
        label={t("auth.masterPassword")}
        size={size}
        value={password}
        onUpdate={(value) => {
          setPassword(value);
          setError("");
        }}
        disabled={busy}
        autoComplete="current-password"
        validationState={error ? "invalid" : undefined}
        errorMessage={error || undefined}
      />
      <Flex gap="spacing-2" wrap="wrap">
        <Button size={size} view="action" type="submit" loading={busy} disabled={!password}>
          {t("backup.title")}
        </Button>
        {busy && !IS_DESKTOP && (
          <Button size={size} view="flat" onClick={() => controller.current?.abort()}>
            {t("backup.cancel")}
          </Button>
        )}
      </Flex>
    </Flex>
  );
};

const ImportForm = () => {
  const { t } = useTranslation();
  const { size } = useShell();
  const { importPasswords, importCsv } = useStoreActions(
    (actions) => actions.nedraModels.passwords
  );
  const getFolders = useStoreActions((actions) => actions.nedraModels.access.getFolders);
  const [mode, setMode] = useState("nedra");
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState("");
  const [onConflict, setOnConflict] = useState("skip");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const csv = mode === "csv";
  const { controlProps, triggerProps } = useFileInput({
    onUpdate: ([selected]) => {
      setFile(selected ?? null);
      setError("");
    },
  });
  const chooseNative = async () => {
    try {
      setFile(await chooseBackup());
      setError("");
    } catch {
      setError(t("importDialog.filePickerError"));
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !file || (!csv && !password)) return;
    setBusy(true);
    setError("");
    try {
      setResult(
        csv
          ? await importCsv({ file, onConflict })
          : await importPasswords({ file, masterPassword: password, onConflict })
      );
      setFile(null);
      setPassword("");
      await getFolders();
    } catch (requestError) {
      setError(requestError.message);
      if (IS_DESKTOP && !csv) setFile(null);
    } finally {
      setBusy(false);
    }
  };

  if (result)
    return (
      <Flex direction="column" gap="spacing-4" minWidth="0" role="status">
        <ImportResult result={result} />
        <Flex gap="spacing-2" wrap="wrap">
          <Button size={size} view="action" component={Link} to="/passwords">
            {t("importDialog.openEntries")}
          </Button>
          <Button size={size} view="flat" onClick={() => setResult(null)}>
            {t("importDialog.another")}
          </Button>
        </Flex>
      </Flex>
    );

  return (
    <Flex as="form" direction="column" gap="spacing-5" minWidth="0" onSubmit={submit}>
      <RadioGroup
        size="l"
        name="import-mode"
        aria-label={t("importDialog.source")}
        direction="vertical"
        disabled={busy}
        value={mode}
        onUpdate={(next) => {
          setMode(next);
          setFile(null);
          setError("");
        }}
        options={[
          { value: "nedra", content: t("importDialog.backupMode") },
          { value: "csv", content: t("importDialog.csvMode") },
        ]}
      />
      {csv && <Text color="secondary">{t("importDialog.csvDescription")}</Text>}
      <Flex alignItems="center" gap="spacing-3" wrap="wrap" minWidth="0">
        {(!IS_DESKTOP || csv) && (
          <input {...controlProps} accept={csv ? ".csv" : ".nedrabackup,.zip"} />
        )}
        <Button
          size={size}
          view="outlined"
          disabled={busy}
          onClick={IS_DESKTOP && !csv ? chooseNative : triggerProps.onClick}
        >
          <Icon data={FileArrowUp} />
          {t(csv ? "importDialog.chooseCsv" : "importDialog.chooseBackup")}
        </Button>
        {file && <Text wordBreak="break-all">{file.name}</Text>}
      </Flex>
      {!csv && (
        <PasswordField
          label={t("importDialog.backupPassword")}
          size={size}
          value={password}
          onUpdate={(value) => {
            setPassword(value);
            setError("");
          }}
          disabled={busy}
          autoComplete="current-password"
          note={t("importDialog.backupPasswordHelp")}
        />
      )}
      <Flex direction="column" gap="spacing-2">
        <Text>{t("importDialog.existingLabel")}</Text>
        <RadioGroup
          size="l"
          name="import-conflict"
          aria-label={t("importDialog.existingLabel")}
          direction="vertical"
          disabled={busy}
          value={onConflict}
          onUpdate={setOnConflict}
          options={[
            { value: "skip", content: t("importDialog.keepExisting") },
            { value: "overwrite", content: t("importDialog.overwrite") },
          ]}
        />
      </Flex>
      {error && (
        <div role="alert">
          <Alert theme="danger" message={error} />
        </div>
      )}
      <Flex>
        <Button
          size={size}
          view="action"
          type="submit"
          loading={busy}
          disabled={!file || (!csv && !password)}
        >
          {t("common.actions.import")}
        </Button>
      </Flex>
    </Flex>
  );
};

const DataSettings = () => {
  const { t } = useTranslation();
  return (
    <>
      <Section title={t("backup.title")} description={t("backup.descriptionFull")}>
        <Text>{t("backup.keepSafe")}</Text>
        <Backup />
      </Section>
      <Section title={t("importDialog.title")}>
        <ImportForm />
      </Section>
    </>
  );
};

export default DataSettings;
