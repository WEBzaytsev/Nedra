import { Alert, Button, Flex, Loader } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import useShell from "../../hooks/useShell";

export const Failure = ({ message, onRetry }) => {
  const { t } = useTranslation();
  const { size } = useShell();
  return (
    <div role="alert">
      <Alert
        theme="danger"
        message={message}
        actions={
          onRetry && (
            <Button size={size} onClick={onRetry}>
              {t("common.actions.retry")}
            </Button>
          )
        }
      />
    </div>
  );
};

export const Loading = () => {
  const { t } = useTranslation();
  return (
    <Flex
      justifyContent="center"
      paddingBlock="spacing-8"
      role="status"
      aria-label={t("common.labels.loading")}
    >
      <Loader size="m" />
    </Flex>
  );
};
