'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { StoreLogo } from '@/components/store-logo';

type Step = 'login' | 'request' | 'reset';
export type WorkspaceSession = { email: string; role: 'ADMIN' | 'STAFF' };

export function AdminAccess({ onLogin, notice, recovery, onReset, onCancel, adminOnly }: {
  onLogin?: (session: WorkspaceSession) => void; notice?: string;
  recovery?: boolean; onReset?: () => void; onCancel?: () => void; adminOnly?: boolean;
}) {
  const [step, setStep] = useState<Step>(recovery ? 'request' : 'login');
  const [email, setEmail] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    setFeedback('');
    try {
      const identity = { email: email.trim() };
      if (step === 'login') {
        const current = await api<WorkspaceSession>('auth/login', 'POST', { ...identity, password: values.get('password') });
        onLogin?.(current);
      } else if (step === 'request') {
        await api('auth/forgot-password', 'POST', identity);
        setStep('reset');
        setFeedback('If the account exists, a reset code has been requested.');
      } else {
        if (values.get('password') !== values.get('confirm')) throw new Error('Passwords must match.');
        await api('auth/reset-password', 'POST', {
          ...identity, code: values.get('code'), password: values.get('password'),
        });
        if (onReset) { onReset(); return; }
        setStep('login');
        setFeedback('Password updated. Sign in with your new password.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Please try again.');
    } finally {
      setPending(false);
    }
  }

  function changeStep(next: Step) {
    setStep(next);
    setError('');
    setFeedback('');
  }

  const heading = step === 'login' ? adminOnly ? 'Store Admin sign in' : 'Workspace sign in' : step === 'request' ? 'Request a reset code' : 'Set a new password';
  const content = <>
      {!recovery && <StoreLogo />}
      {recovery ? <h2>{heading}</h2> : <h1 id="auth-heading">{heading}</h1>}
      {step === 'login' && notice && <p role="status">{notice}</p>}
      <form key={step} onSubmit={submit} className="form">
        <label>Email <input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        {step === 'reset' && <label>Six-digit code <input name="code" pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code" required /></label>}
        {step !== 'request' && <label>{step === 'login' ? 'Password' : 'New password'} <input type="password" name="password" autoComplete={step === 'login' ? 'current-password' : 'new-password'} required minLength={step === 'reset' ? 12 : 1} maxLength={128} /></label>}
        {step === 'reset' && <label>Confirm password <input type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={128} /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        {feedback && <p role="status">{feedback}</p>}
        <button className="primary" disabled={pending}>{pending ? 'Please wait' : step === 'login' ? 'Sign in' : step === 'request' ? 'Send code' : 'Reset password'}</button>
      </form>
      {step === 'login'
        ? <button className="text-button" onClick={() => changeStep('request')}>Forgot password?</button>
        : <button className="text-button" disabled={pending} onClick={() => recovery ? onCancel?.() : changeStep('login')}>
            {recovery ? 'Back to unlock' : 'Back to sign in'}</button>}
      {step === 'reset' && <button className="text-button" onClick={() => changeStep('request')}>Request another code</button>}
  </>;
  return recovery ? <div>{content}</div>
    : <main className="sign-in"><section className="panel auth-panel" aria-labelledby="auth-heading">{content}</section></main>;
}
