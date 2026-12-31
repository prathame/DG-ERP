import { useCallback, useEffect, useRef, useState } from 'react';

/** One read at a time; writes invalidate older reads and always require a fresh snapshot. */
export function useHospitalityFeed<T>(read: () => Promise<T>, initial: T, interval: number) {
  const [data, setData] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const pending = useRef(false);
  const mounted = useRef(false);
  const readable = useRef(false);
  const reading = useRef<Promise<T> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (busy) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      setRefreshing(true);
      try {
        // A superseded effect can finish its transport; never start an overlapping read.
        const request = reading.current ?? read();
        reading.current = request;
        let result: T;
        try {
          result = await request;
        } finally {
          if (reading.current === request) reading.current = null;
        }
        if (!active || pending.current) return;
        setData(result);
        setLoaded(true);
        readable.current = true;
        setError('');
        timer = setTimeout(load, interval);
      } catch (e) {
        if (active && !pending.current) {
          readable.current = false;
          setError(e instanceof Error ? e.message : 'Unable to refresh. Try again.');
        }
      } finally {
        if (active && !pending.current) setRefreshing(false);
      }
    };
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [read, interval, version, busy]);
  const refresh = useCallback(() => {
    if (!pending.current) setVersion(v => v + 1);
  }, []);
  async function act(write: () => Promise<unknown>) {
    if (pending.current || !readable.current) return false;
    pending.current = true;
    readable.current = false;
    setBusy(true);
    setNotice('');
    try {
      // Drain the previous read so a post-write refresh cannot reuse pre-write data.
      await reading.current?.catch(() => undefined);
      await write();
      return true;
    } catch (e) {
      if (mounted.current)
        setNotice(
          `${e instanceof Error ? e.message : 'Action failed'}. Check the refreshed state before trying again.`,
        );
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        setVersion(v => v + 1);
      }
    }
  }
  return {
    data,
    loaded,
    refreshing,
    error,
    notice,
    busy,
    refresh,
    act,
    unavailable: !loaded || !!error || busy || refreshing,
  };
}
