import { useCallback, useEffect, useRef, useState } from 'react';

export function useLoad(fn, deps = []) {
  const [st, set] = useState({ data: null, loading: true, error: null });
  const ref = useRef(fn); ref.current = fn;
  const reload = useCallback(async (silent) => {
    if (!silent) set((s) => ({ ...s, loading: true, error: null }));
    try { set({ data: await ref.current(), loading: false, error: null }); } catch (e) { set({ data: null, loading: false, error: e.message }); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, deps);
  return { ...st, reload };
}
