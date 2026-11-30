import { useId } from "react";
import { ArrowRotateRight } from "@gravity-ui/icons";
import { Box, Button, Card, Flex, Icon, NumberInput, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

const CHAR_OPTS = [
  { key: "uppercase", label: "A–Z" },
  { key: "lowercase", label: "a–z" },
  { key: "numbers", label: "0–9" },
  { key: "symbols", label: "!@#" },
];

const CHAR_KEYS = CHAR_OPTS.map((option) => option.key);

const PasswordGenerator = ({
  options,
  onChangeLength,
  onToggleClass,
  onRegenerate,
  canUndo = false,
  onUndo,
}) => {
  const { t } = useTranslation();
  const lengthId = useId();
  const onlySelectedKey =
    CHAR_KEYS.filter((key) => options[key]).length === 1
      ? CHAR_KEYS.find((key) => options[key])
      : null;

  return (
    <Card type="container" view="outlined" size="l">
      <Flex direction="column" gap="spacing-3" minWidth="0" padding="spacing-3">
        <Flex
          direction={{ xs: "column", s: "row" }}
          gap="spacing-3"
          alignItems={{ xs: "stretch", s: "center" }}
          minWidth="0"
        >
          <Flex gap="spacing-2" alignItems="center" flexShrink={0}>
            <Text as="label" htmlFor={lengthId}>
              {t("generator.length")}
            </Text>
            <Box width="80px" flexShrink={0}>
              <NumberInput
                id={lengthId}
                value={options.length}
                min={8}
                max={64}
                step={1}
                size="l"
                onUpdate={(value) => {
                  if (value !== undefined) onChangeLength(value);
                }}
              />
            </Box>
          </Flex>
          <Flex gap="spacing-2" minWidth="0" wrap="wrap" alignItems="center">
            <Text>{t("generator.characterSets")}</Text>
            {CHAR_OPTS.map(({ key, label }) => (
              <Button
                key={key}
                size="l"
                view="outlined"
                selected={options[key]}
                disabled={onlySelectedKey === key}
                onClick={() => onToggleClass(key)}
                aria-pressed={options[key]}
              >
                <Text variant="code-1">{label}</Text>
              </Button>
            ))}
          </Flex>
        </Flex>
        <Flex direction="column" gap="spacing-2">
          {canUndo && (
            <Button type="button" size="xl" view="flat-secondary" width="max" onClick={onUndo}>
              {t("generator.undoReplacement")}
            </Button>
          )}
          <Button type="button" size="xl" view="action" width="max" onClick={onRegenerate}>
            <Icon data={ArrowRotateRight} />
            {t("entry.actions.generatePassword")}
          </Button>
        </Flex>
      </Flex>
    </Card>
  );
};

export { CHAR_KEYS };
export default PasswordGenerator;
