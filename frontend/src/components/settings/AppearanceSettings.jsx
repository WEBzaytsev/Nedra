import { Flex, SegmentedRadioGroup, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import { useColorMode } from "../../hooks/useColorMode";
import useShell from "../../hooks/useShell";

const Choice = ({ label, ...props }) => {
  const { size } = useShell();
  return (
    <Flex direction="column" gap="spacing-2">
      <Text>{label}</Text>
      <SegmentedRadioGroup size={size} aria-label={label} {...props} />
    </Flex>
  );
};

const AppearanceSettings = () => {
  const { t, i18n } = useTranslation();
  const { mode, setMode } = useColorMode();
  return (
    <Flex direction="column" gap="spacing-5">
      <Choice
        label={t("settings.theme")}
        name="theme"
        value={mode}
        onUpdate={setMode}
        options={[
          { value: "light", content: t("theme.light") },
          { value: "dark", content: t("theme.dark") },
        ]}
      />
      <Choice
        label={t("language.label")}
        name="language"
        value={(i18n.resolvedLanguage ?? i18n.language).split("-")[0]}
        onUpdate={(language) => i18n.changeLanguage(language)}
        options={[
          { value: "ru", content: t("language.russian") },
          { value: "en", content: t("language.english") },
        ]}
      />
    </Flex>
  );
};

export default AppearanceSettings;
