import { useId, useState } from "react";
import { Alert, Box, Button, Flex, NumberInput, Switch, Text } from "@gravity-ui/uikit";
import { useStoreActions, useStoreState } from "easy-peasy";
import { useTranslation } from "react-i18next";

import { useNotify } from "../../hooks/useNotify";
import useShell from "../../hooks/useShell";

const FIELDS = [
  { key: "inactivity_ms", name: "inactivity", min: 30, max: 3600 },
  { key: "warn_before_ms", name: "warning", min: 5, max: 600 },
  { key: "hidden_ms", name: "hidden", min: 10, max: 3600 },
  { key: "debounce_ms", name: "debounce", min: 1, max: 10 },
  { key: "clipboard_clear_ms", name: "clipboard", min: 5, max: 600 },
];

const toForm = (settings) => ({
  ...Object.fromEntries(FIELDS.map(({ key }) => [key, Math.round(settings[key] / 1000)])),
  update_check_enabled: settings.update_check_enabled ?? true,
});

const LockForm = ({ settings }) => {
  const { t } = useTranslation();
  const { notify } = useNotify();
  const { size } = useShell();
  const id = useId();
  const update = useStoreActions((actions) => actions.nedraModels.settings.update);
  const saved = toForm(settings);
  const [form, setForm] = useState(saved);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const change = (patch) => {
    setForm({ ...form, ...patch });
    setError(null);
  };
  const reject = (key, message) => {
    setError({ key, message });
    document.getElementById(`${id}-${key}`)?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    const wrong = FIELDS.find(
      ({ key, min, max }) => !Number.isInteger(form[key]) || form[key] < min || form[key] > max
    );
    if (wrong) {
      reject(
        wrong.key,
        t("settings.rangeValidation", {
          label: t(`settings.fields.${wrong.name}`),
          min: wrong.min,
          max: wrong.max,
        })
      );
      return;
    }
    if (form.warn_before_ms >= form.inactivity_ms) {
      reject("warn_before_ms", t("settings.warningValidation"));
      return;
    }
    setBusy(true);
    try {
      await update({
        ...Object.fromEntries(FIELDS.map(({ key }) => [key, form[key] * 1000])),
        update_check_enabled: form.update_check_enabled,
      });
      notify(t("settings.saved"), { theme: "success" });
    } catch (requestError) {
      setError({ message: requestError.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Flex as="form" direction="column" gap="spacing-5" minWidth="0" onSubmit={submit}>
      {FIELDS.map(({ key, name, min, max }) => (
        <Flex
          key={key}
          direction={{ xs: "column", s: "row" }}
          gap="spacing-2"
          justifyContent="space-between"
          minWidth="0"
        >
          <Flex direction="column" minWidth="0">
            <Text as="label" htmlFor={`${id}-${key}`}>
              {t(`settings.fields.${name}`)}
            </Text>
            <Text id={`${id}-${key}-help`} color="secondary">
              {t(`settings.fields.${name}Help`)}
            </Text>
          </Flex>
          <Box width="160px" flexShrink={0}>
            <NumberInput
              id={`${id}-${key}`}
              size={size}
              value={form[key]}
              min={min}
              max={max}
              disabled={busy}
              endContent={<Text color="secondary">{t("common.labels.secondsShort")}</Text>}
              controlProps={{ "aria-describedby": `${id}-${key}-help` }}
              validationState={error?.key === key ? "invalid" : undefined}
              errorMessage={error?.key === key ? error.message : undefined}
              onUpdate={(value) => change({ [key]: value })}
            />
          </Box>
        </Flex>
      ))}
      <Switch
        size="m"
        checked={form.update_check_enabled}
        disabled={busy}
        onUpdate={(update_check_enabled) => change({ update_check_enabled })}
      >
        {t("settings.fields.updates")}
      </Switch>
      {error && !error.key && (
        <div role="alert">
          <Alert theme="danger" message={error.message} />
        </div>
      )}
      <Flex>
        <Button
          size={size}
          type="submit"
          view="action"
          loading={busy}
          disabled={JSON.stringify(form) === JSON.stringify(saved)}
        >
          {t("common.actions.save")}
        </Button>
      </Flex>
    </Flex>
  );
};

const LockSettings = () => {
  const { settings, loaded } = useStoreState((state) => state.nedraModels.settings);
  return <LockForm key={String(loaded)} settings={settings} />;
};

export default LockSettings;
