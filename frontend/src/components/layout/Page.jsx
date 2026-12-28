import { useEffect, useRef } from "react";
import { Box, Flex, Text } from "@gravity-ui/uikit";
import { useLocation } from "react-router-dom";

import useShell from "../../hooks/useShell";
import { getPageScrollTarget } from "../../lib/pageScroll";
import { BackButton } from "./Dock";

export const Section = ({ title, description, children, ...props }) => (
  <Flex as="section" direction="column" gap="spacing-4" minWidth="0" aria-label={title} {...props}>
    <Flex direction="column" gap="spacing-1" minWidth="0">
      <Text as="h2" variant="subheader-3" style={{ margin: 0 }}>
        {title}
      </Text>
      {description && (
        <Text color="secondary" wordBreak="break-word">
          {description}
        </Text>
      )}
    </Flex>
    {children}
  </Flex>
);

const Page = ({ title, actions, onBack, backLabel, children }) => {
  const { compact } = useShell();
  const { pathname } = useLocation();
  const heading = useRef(null);
  useEffect(() => {
    if (compact) getPageScrollTarget().scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [compact, pathname]);
  return (
    <Box height={compact ? undefined : "100%"} overflow={compact ? undefined : "auto"}>
      <Flex
        direction="column"
        gap="spacing-6"
        minWidth="0"
        maxWidth="860px"
        paddingInline={compact ? "spacing-4" : "spacing-8"}
        paddingBlock={compact ? "spacing-4" : "spacing-6"}
      >
        {onBack && <BackButton onClick={onBack} label={backLabel} />}
        <Flex as="header" alignItems="center" justifyContent="space-between" gap="spacing-3">
          <Box as="h1" margin="0" minWidth="0" ref={heading} tabIndex={-1} style={{ outline: 0 }}>
            <Text variant="header-1" wordBreak="break-word">
              {title}
            </Text>
          </Box>
          {actions}
        </Flex>
        {children}
      </Flex>
    </Box>
  );
};

export default Page;
