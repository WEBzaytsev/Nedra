import { Link } from "@gravity-ui/uikit";
import { useHref, useLinkClickHandler } from "react-router-dom";

// A Gravity link that navigates inside the app.
const AppLink = ({ to, replace, state, children }) => {
  const href = useHref(to);
  const onClick = useLinkClickHandler(to, { replace, state });
  return (
    <Link href={href} onClick={onClick}>
      {children}
    </Link>
  );
};

export default AppLink;
