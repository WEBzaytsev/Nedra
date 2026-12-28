import { Flex, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

const EVENTS_SHOWN = 20;

const AuditLog = ({ events }) => {
  const { t, i18n } = useTranslation();
  if (!events.length) return <Text color="secondary">{t("folderAccess.noAudit")}</Text>;
  return (
    <Flex role="list" direction="column" gap="spacing-3" minWidth="0">
      {events.slice(0, EVENTS_SHOWN).map((event) => (
        <Flex key={event.id} role="listitem" direction="column" minWidth="0">
          <Text wordBreak="break-word">
            {t(`folderAccess.actions.${event.action}`, {
              defaultValue: event.action,
              actor: event.actor_username || t("folderAccess.systemActor"),
              target: event.target_username || event.target_group_name || "",
            })}
          </Text>
          <Text as="time" variant="caption-2" color="secondary" dateTime={event.created}>
            {new Date(
              /[zZ]|[+-]\d\d:\d\d$/.test(event.created) ? event.created : `${event.created}Z`
            ).toLocaleString(i18n.resolvedLanguage)}
          </Text>
        </Flex>
      ))}
    </Flex>
  );
};

export default AuditLog;
