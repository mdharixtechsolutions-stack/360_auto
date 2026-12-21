import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

export default function useDateRangeRecords(path, fromDate, toDate, refreshKey) {
  const requestId = useRef(0);
  const [retryToken, setRetryToken] = useState(0);
  const [result, setResult] = useState({
    path: null,
    fromDate: null,
    toDate: null,
    refreshKey: null,
    records: null,
    loading: false,
    error: null,
  });
  const active = Boolean(fromDate || toDate);

  useEffect(() => {
    if (!active) {
      setResult({ path, fromDate, toDate, refreshKey, records: null, loading: false, error: null });
      return undefined;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setResult({
        path,
        fromDate,
        toDate,
        refreshKey,
        records: null,
        loading: false,
        error: 'The start date must be on or before the end date.',
      });
      return undefined;
    }

    const controller = new AbortController();
    const currentRequestId = ++requestId.current;
    const requestContext = { path, fromDate, toDate, refreshKey };
    setResult({ ...requestContext, records: null, loading: true, error: null });
    api.get(path, {
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
    }, { signal: controller.signal })
      .then((response) => {
        if (requestId.current === currentRequestId) {
          setResult({ ...requestContext, records: response.records || [], loading: false, error: null });
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || requestId.current !== currentRequestId) return;
        setResult({
          ...requestContext,
          records: null,
          loading: false,
          error: error.message || 'Unable to load records for this date range.',
        });
      });

    return () => controller.abort();
  }, [active, fromDate, toDate, path, refreshKey, retryToken]);

  const isCurrent = result.path === path
    && result.fromDate === fromDate
    && result.toDate === toDate
    && result.refreshKey === refreshKey;
  return {
    records: isCurrent ? result.records : null,
    loading: active && (!isCurrent || result.loading),
    error: isCurrent ? result.error : null,
    active,
    retry: () => setRetryToken((current) => current + 1),
  };
}
