import { Alert, Box, Button, Card, Container, DefinitionList, Flex, Text } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import BrandMark from "./BrandMark";

// One approval screen for every client that asks to connect: Desktop and the extension.
// outcome: {theme, message} once the request is answered or cannot be answered.
const ConnectRequest = ({ title, description, details, outcome, busy, onAnswer }) => {
  const { t } = useTranslation();
  return (
    <Container maxWidth="480px" gutters="spacing-3" paddingBlock="spacing-10">
      <Card view="outlined">
        <Flex direction="column" gap="spacing-5" padding="spacing-6">
          <Flex alignItems="center" gap="spacing-2">
            <BrandMark />
            <Text variant="subheader-3">Nedra</Text>
          </Flex>
          <Box as="h1" margin="0">
            <Text variant="header-1">{title}</Text>
          </Box>
          {outcome ? (
            <Alert theme={outcome.theme} message={outcome.message} />
          ) : (
            <>
              <Text>{description}</Text>
              {details ? (
                <>
                  <DefinitionList direction="vertical">
                    {details.map(({ name, value }) => (
                      <DefinitionList.Item key={name} name={name}>
                        {value}
                      </DefinitionList.Item>
                    ))}
                  </DefinitionList>
                  <Flex direction="column" gap="spacing-3">
                    <Button view="action" size="xl" loading={busy} onClick={() => onAnswer(true)}>
                      {t("connectRequest.allow")}
                    </Button>
                    <Button size="xl" disabled={busy} onClick={() => onAnswer(false)}>
                      {t("connectRequest.deny")}
                    </Button>
                  </Flex>
                </>
              ) : (
                <Text role="status">{t("common.labels.loading")}</Text>
              )}
            </>
          )}
        </Flex>
      </Card>
    </Container>
  );
};

export default ConnectRequest;
