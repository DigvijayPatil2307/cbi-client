'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { message } from './business';

type Saved<T> = { data: T; revision: number };
type DraftKind = 'purchase' | 'sale';
const pendingWrites: Partial<Record<DraftKind, Promise<void>>> = {};

export function useDraft<T>(kind: DraftKind, empty: () => T) {
  const [data, setData] = useState<T | null>(null);
  const [feedback, setFeedback] = useState('');
  const revision = useRef(0);
  const first = useRef(empty);
  const edit = useRef(0);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    (pendingWrites[kind] ?? Promise.resolve()).then(() => api<Saved<T> | null>('drafts/' + kind)).then((draft) => {
      if (cancelled) return;
      revision.current = draft?.revision ?? 0;
      setData(draft?.data ?? first.current());
    }).catch((failure) => { if (!cancelled) setFeedback(message(failure)); });
    return () => { cancelled = true; active.current = false; };
  }, [kind]);

  function update(next: T) {
    const version = ++edit.current;
    setData(next);
    setFeedback('Saving draft…');
    pendingWrites[kind] = (pendingWrites[kind] ?? Promise.resolve()).then(async () => {
      if (version !== edit.current) return;
      try {
        const saved = await api<Saved<T>>('drafts/' + kind, 'PUT', { revision: revision.current, data: next });
        revision.current = saved.revision;
        if (active.current && version === edit.current) setFeedback('Draft saved');
      } catch (failure) {
        if (active.current && version === edit.current) setFeedback(message(failure));
      }
    });
  }

  return { data, update, feedback };
}
