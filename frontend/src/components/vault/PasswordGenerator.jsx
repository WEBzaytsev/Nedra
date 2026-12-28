import { useId, useState } from "react";
import { ArrowRotateRight } from "@gravity-ui/icons";
import { Button, Flex, Icon, NumberInput, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";
import { DEFAULT_PASSWORD_OPTIONS, generatePassword } from "../../lib/passwordGenerator";

const CHARACTER_SETS = [
  { key: "uppercase", label: "A–Z" },
  { key: "lowercase", label: "a–z" },
  { key: "numbers", label: "0–9" },
  { key: "symbols", label: "!@#" },
];

// Every change of the options produces a new password at once.
const PasswordGenerator = ({ onGenerate, onUndo }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  const lengthId = useId();
  const [options, setOptions] = useState(DEFAULT_PASSWORD_OPTIONS);
  const enabled = CHARACTER_SETS.filter(({ key }) => options[key]);
  const apply = (next) => {
    setOptions(next);
    onGenerate(generatePassword(next));
  };
  return (
    <Flex direction="column" gap="spacing-3" minWidth="0">
      <Flex gap="spacing-3" alignItems="center" wrap="wrap" minWidth="0">
        <Flex gap="spacing-2" alignItems="center">
          <Text as="label" htmlFor={lengthId}>
            {t("generator.length")}
          </Text>
          <NumberInput
            id={lengthId}
            value={options.length}
            min={8}
            max={64}
            size={size}
            style={{ width: 88 }}
            onUpdate={(length) => length && apply({ ...options, length })}
          />
        </Flex>
        <Flex role="group" aria-label={t("generator.characterSets")} gap="spacing-1">
          {CHARACTER_SETS.map(({ key, label }) => (
            <Button
              key={key}
              size={size}
              view="outlined"
              selected={options[key]}
              aria-pressed={options[key]}
              disabled={options[key] && enabled.length === 1}
              onClick={() => apply({ ...options, [key]: !options[key] })}
            >
              {label}
            </Button>
          ))}
        </Flex>
      </Flex>
      <Flex gap="spacing-2" wrap="wrap">
        <Button size={size} view="outlined" onClick={() => apply(options)}>
          <Icon data={ArrowRotateRight} />
          {t("generator.another")}
        </Button>
        {onUndo && (
          <Button size={size} view="flat-secondary" onClick={onUndo}>
            {t("generator.undoReplacement")}
          </Button>
        )}
      </Flex>
    </Flex>
  );
};

export default PasswordGenerator;
