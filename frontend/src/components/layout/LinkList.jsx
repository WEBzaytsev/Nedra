import { ChevronRight } from "@gravity-ui/icons";
import { Flex, Icon, List } from "@gravity-ui/uikit";
import { Link } from "react-router-dom";

// items: {to, title, description?, end?}
const LinkList = ({ label, items }) => (
  <Flex as="nav" aria-label={label} direction="column">
    {items.map(({ to, title, description, end }) => (
      <List.ItemView
        key={to}
        component={Link}
        to={to}
        size="xl"
        description={description}
        endContent={
          <Flex alignItems="center" gap="spacing-2">
            {end}
            <Icon data={ChevronRight} />
          </Flex>
        }
      >
        {title}
      </List.ItemView>
    ))}
  </Flex>
);

export default LinkList;
