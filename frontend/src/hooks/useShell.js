import { useLayoutContext } from "@gravity-ui/uikit";

// compact: one column with a bottom dock; sidebar: the navigation is always visible.
export default function useShell() {
  const { isMediaActive } = useLayoutContext();
  const compact = !isMediaActive("m");
  return { compact, sidebar: isMediaActive("l"), size: compact ? "xl" : "l" };
}
