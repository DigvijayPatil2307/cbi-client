'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { message } from '@/lib/business';
import { AdminAccess } from './admin-access';

type Props = {
  staff: boolean;
  unlock: (remainingMs: number) => void;
  exit: () => void;
  switchAccount: () => Promise<void>;
  reset: () => void;
};

export function AdminUnlockDialog({ staff, unlock, exit, switchAccount, reset }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const modal = dialog.current;
    const trigger = document.activeElement as HTMLElement | null;
    modal?.showModal();
    return () => { modal?.close(); if (trigger?.isConnected) trigger.focus(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setPending(true);
    setError('');
    try {
      const grant = await api<{ remainingMs: number }>('auth/admin-unlock', 'POST', { password });
      unlock(grant.remainingMs);
    } catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }

  return <dialog ref={dialog} className="panel admin-gate" aria-labelledby="admin-gate-title"
    onCancel={(event) => { event.preventDefault(); if (!pending && !recovery) exit(); }}>
    <h2 id="admin-gate-title">{staff ? 'Store Admin access' : 'Unlock Store Admin'}</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {staff ? <>
      <p>Sign in with the Store Admin account to open the profile and reports.</p>
      <div className="inline">
        <button className="primary" disabled={pending} onClick={async () => {
          setPending(true);
          try { await switchAccount(); } catch (failure) { setError(message(failure)); setPending(false); }
        }}>Switch account</button>
        <button disabled={pending} onClick={exit}>Cancel</button>
      </div>
    </> : recovery ? <AdminAccess recovery onReset={reset} onCancel={() => setRecovery(false)} /> : <>
      <p>Enter your Store Admin password to open the private area.</p>
      <form className="form" onSubmit={submit}>
        <label>Admin password <input name="password" type={visible ? 'text' : 'password'}
          autoComplete="current-password" autoFocus required maxLength={128} disabled={pending} /></label>
        <div className="inline">
          <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'} password</button>
          <button type="button" disabled={pending} className="text-button" onClick={() => { setError(''); setRecovery(true); }}>Forgot password?</button>
        </div>
        <div className="inline"><button className="primary" disabled={pending}>{pending ? 'Checking…' : 'Unlock'}</button>
          <button type="button" disabled={pending} onClick={exit}>Cancel</button></div>
      </form>
    </>}
  </dialog>;
}
