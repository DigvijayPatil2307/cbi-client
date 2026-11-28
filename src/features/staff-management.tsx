'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { message } from '@/lib/business';
import { useResource } from '@/lib/use-resource';

type Staff = { id: number; email: string; displayName: string; disabledAt: string | null };

export function StaffManagement() {
  const staff = useResource<Staff[]>('staff');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function act(operation: () => Promise<unknown>, success: string) {
    setPending(true);
    setFeedback('');
    setError('');
    try { await operation(); staff.refresh(); setFeedback(success); }
    catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form));
    await act(async () => { await api('staff', 'POST', input); form.reset(); }, 'Staff account created.');
  }

  return <section className="panel stack">
    <h2>Staff accounts</h2>
    {staff.error && <p role="alert" className="error">{staff.error}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    <form className="form" onSubmit={create}>
      <fieldset className="fields form" disabled={pending}>
        <label>Staff name <input name="displayName" required maxLength={80} /></label>
        <label>Staff email <input type="email" name="email" required maxLength={254} /></label>
        <label>Initial staff password <input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label>
      </fieldset>
      <button className="primary" disabled={pending}>Create staff account</button>
    </form>
    {staff.data?.length === 0 && <p>No staff accounts yet.</p>}
    {staff.data?.map((row) => <div className="row" key={row.id}>
      <span><strong>{row.displayName}</strong> · {row.email}</span>
      {row.disabledAt ? <span>Disabled</span> : <button disabled={pending} onClick={() =>
        void act(() => api('staff/' + row.id + '/disable', 'POST'), 'Staff access revoked.')}>Disable access</button>}
    </div>)}
  </section>;
}
