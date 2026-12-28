import { useState } from "react";
import { Button, Flex, TextInput } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../hooks/useShell";

const RenameForm = ({ label, value, onSave, busy, maxLength = 255 }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const [name, setName] = useState(value);
  const next = name.trim();
  return (
    <Flex
      as="form"
      gap="spacing-2"
      minWidth="0"
      onSubmit={(event) => {
        event.preventDefault();
        if (next && next !== value && !busy) onSave(next);
      }}
    >
      <TextInput
        size={size}
        value={name}
        onUpdate={setName}
        disabled={busy}
        controlProps={{ "aria-label": label, maxLength }}
      />
      <Button size={size} type="submit" disabled={busy || !next || next === value}>
        {t("common.actions.save")}
      </Button>
    </Flex>
  );
};

export default RenameForm;
