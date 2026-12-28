import { useContext } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "@gravity-ui/icons";
import { Button, Flex, Icon } from "@gravity-ui/uikit";
import { useTranslation } from "react-i18next";

import { DockContext } from "../../hooks/DockContext";
import useShell from "../../hooks/useShell";

// Actions of the open task: in the flow on wide screens, at the bottom edge on phones.
const Dock = ({ children }) => {
  const target = useContext(DockContext);
  const { compact } = useShell();
  if (!compact) return <Flex gap="spacing-3">{children}</Flex>;
  return target && createPortal(children, target);
};

export const BackButton = ({ onClick, label }) => {
  const { t } = useTranslation();
  const { compact, size } = useShell();
  return (
    <Dock>
      <Button
        size={size}
        view="flat-secondary"
        width={compact ? "max" : undefined}
        style={{ order: -1 }}
        onClick={onClick}
      >
        <Icon data={ArrowLeft} />
        {(!compact && label) || t("navigation.back")}
      </Button>
    </Dock>
  );
};

export default Dock;
