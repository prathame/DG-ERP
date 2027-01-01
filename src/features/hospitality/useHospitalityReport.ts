import { useEffect, useState } from 'react';
export type HospitalityPeriod = 'today' | 'week';
/** Period snapshots never cross selections; live reads run sequentially. */
export function useHospitalityReport<T>(read: (period: HospitalityPeriod) => Promise<T>, interval?: number) {
  const [period, setPeriod] = useState<HospitalityPeriod>('today');
  const [snapshot, setSnapshot] = useState<{ period: HospitalityPeriod; data: T } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setSnapshot(null);
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await read(period);
        if (!active) return;
        setSnapshot({ period, data });
        if (interval) timer = setTimeout(load, interval);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load report');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [read, period, interval, version]);
  return {
    period,
    setPeriod,
    data: snapshot?.period === period ? snapshot.data : null,
    loading,
    error,
    refresh: () => setVersion(v => v + 1),
  };
}
