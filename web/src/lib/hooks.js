/** Small data-fetching hooks with explicit loading / error / empty states. */
import { useCallback, useEffect, useRef, useState } from "react";
import { getHealth, getMetrics } from "./api.js";

function useAsync(fn, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const fnRef = useRef(fn);

  useEffect(() => {
    fnRef.current = fn;
  });

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      setState({ data: null, error, loading: false });
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    (async () => {
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const data = await fnRef.current();
        if (alive) setState({ data, error: null, loading: false });
      } catch (error) {
        if (alive) setState({ data: null, error, loading: false });
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { ...state, refetch: run };
}

export function useHealth({ pollMs = 0 } = {}) {
  const hook = useAsync(() => getHealth(), []);
  const { refetch } = hook;

  useEffect(() => {
    if (!pollMs) return undefined;
    const id = setInterval(() => {
      refetch();
    }, pollMs);
    return () => clearInterval(id);
  }, [pollMs, refetch]);

  return hook;
}

export function useMetrics() {
  return useAsync(() => getMetrics(), []);
}

export default useAsync;
