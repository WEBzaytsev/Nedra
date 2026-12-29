import { Navigate, useLocation } from "react-router-dom";

import DesktopConnectPage from "./pages/DesktopConnectPage";
import DesktopSessionPage from "./pages/DesktopSessionPage";
import ExtensionConnectPage from "./pages/ExtensionConnectPage";
import EntriesPage from "./pages/EntriesPage";
import FolderSettingsPage from "./pages/FolderSettingsPage";
import GroupPage from "./pages/GroupPage";
import GroupsPage from "./pages/GroupsPage";
import LoginPage from "./pages/LoginPage";
import SettingsPage from "./pages/SettingsPage";
import TrashPage from "./pages/TrashPage";
import UserCreatePage from "./pages/UserCreatePage";
import UserPage from "./pages/UserPage";
import UsersPage from "./pages/UsersPage";
import { getCurrentUser, isAuth } from "./utils";

const ProtectedRoute = ({ children, role }) => {
  const location = useLocation();
  if (!isAuth()) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ returnTo: location.pathname + location.search + location.hash }}
      />
    );
  }
  if (role && getCurrentUser()?.role !== role) return <Navigate to="/passwords" replace />;
  return children;
};

// A place is remounted when its address changes, so search and selection never leak between places.
const Place = ({ place }) => {
  const { pathname } = useLocation();
  return <EntriesPage key={pathname} place={place} />;
};

const Keyed = ({ page: Content }) => {
  const { pathname } = useLocation();
  return <Content key={pathname} />;
};

const guarded = (path, element, role) => ({
  path,
  element: <ProtectedRoute role={role}>{element}</ProtectedRoute>,
});

const routes = [
  { path: "/login", element: <LoginPage /> },
  { path: "/desktop-session", element: <DesktopSessionPage /> },
  guarded("/desktop-connect", <DesktopConnectPage />),
  guarded("/extension-connect", <ExtensionConnectPage />),
  guarded("/passwords", <Place place="all" />),
  guarded("/favorites", <Place place="favorites" />),
  guarded("/check", <Place place="check" />),
  guarded("/folders/:id", <Place place="folder" />),
  guarded("/folders/:id/settings", <Keyed page={FolderSettingsPage} />),
  guarded("/trash", <TrashPage />),
  guarded("/settings/:section?", <SettingsPage />),
  guarded("/users", <UsersPage />, "admin"),
  guarded("/users/new", <UserCreatePage />, "admin"),
  guarded("/users/:id", <Keyed page={UserPage} />, "admin"),
  guarded("/groups", <GroupsPage />, "admin"),
  guarded("/groups/:id", <Keyed page={GroupPage} />, "admin"),
];

export default routes;
