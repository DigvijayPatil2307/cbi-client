'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { message } from './business';

export function useResource<T>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);
  useEffect(() => {
    let active = true;
    api<T>(path).then(
      (data) => { if (active) setState({ data }); },
      (failure) => { if (active) setState((current) => ({ ...current, error: message(failure) })); },
    );
    return () => { active = false; };
  }, [path, revision]);
  return { ...state, refresh };
}
