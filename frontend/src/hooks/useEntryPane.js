import { useCallback, useMemo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

// The entry pane lives in the address: ?entry=<id|new>&view=<edit|access|history>.
// The history state keeps how the pane was reached: `depth` is the number of steps from the list,
// `nested` marks a view opened from its entry.
export default function useEntryPane() {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const entry = params.get("entry");
  const view = params.get("view");

  const show = useCallback(
    (id, nextView, options) => {
      const search = new URLSearchParams({ entry: String(id) });
      if (nextView) search.set("view", nextView);
      navigate({ pathname, search: search.toString() }, options);
    },
    [navigate, pathname]
  );

  return useMemo(() => {
    const depth = state?.depth ?? 0;
    const pushed = { depth: entry && !depth ? 0 : depth + 1 };
    return {
      entry,
      view,
      focus: state?.focus,
      // Choosing another entry replaces the open one, so Back leads to the list.
      open: (id) =>
        entry
          ? show(id, null, { replace: true, state: { depth } })
          : show(id, null, { state: pushed }),
      openView: (id, nextView, focus) =>
        show(id, nextView, {
          state: { ...pushed, focus, nested: !view && entry === String(id) },
        }),
      finish: (id) =>
        state?.nested ? navigate(-1) : show(id, null, { replace: true, state: { depth } }),
      close: () => {
        if (state?.nested) navigate(-1);
        else if (depth) navigate(-depth);
        else navigate(pathname, { replace: true });
      },
    };
  }, [entry, view, state, show, navigate, pathname]);
}
