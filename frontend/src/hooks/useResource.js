import { useCallback, useEffect, useRef, useState } from "react";

import { useNotify } from "./useNotify";

// Loads data for a screen and runs changes that reload it. `loader` must be stable.
export default function useResource(loader) {
  const { notify } = useNotify();
  const [state, setState] = useState({ data: null, error: "" });
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const current = ++generation.current;
    try {
      const data = await loader();
      if (current === generation.current) setState({ data, error: "" });
    } catch (error) {
      if (current === generation.current)
        setState((previous) => ({ ...previous, error: error.message }));
    }
  }, [loader]);

  useEffect(() => {
    setState({ data: null, error: "" });
    reload();
    return () => {
      generation.current += 1;
    };
  }, [reload]);

  const run = async (operation, message) => {
    setBusy(true);
    try {
      await operation();
      await reload();
      if (message) notify(message, { theme: "success" });
      return true;
    } catch (error) {
      notify(error.message, { theme: "danger" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { ...state, busy, reload, run };
}
