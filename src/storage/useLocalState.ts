import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_STATE, loadLocalState, LocalState } from './localStore';

export function useLocalState() {
  const [state, setState] = useState<LocalState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const next = await loadLocalState();
    setState(next);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, loaded, reload };
}
