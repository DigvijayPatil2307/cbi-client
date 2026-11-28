'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';

type Step = 'login' | 'request' | 'reset';

export function AdminAccess({ onLogin }: { onLogin: (email: string) => void }) {
  const [step, setStep] = useState<Step>('login');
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
        const current = await api<{ email: string }>('auth/login', 'POST', { ...identity, password: values.get('password') });
        onLogin(current.email);
      } else if (step === 'request') {
        await api('auth/forgot-password', 'POST', identity);
        setStep('reset');
        setFeedback('If the account exists, a reset code has been requested.');
      } else {
        if (values.get('password') !== values.get('confirm')) throw new Error('Passwords must match.');
        await api('auth/reset-password', 'POST', {
          ...identity, code: values.get('code'), password: values.get('password'),
        });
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

  const heading = step === 'login' ? 'Admin sign in' : step === 'request' ? 'Request a reset code' : 'Set a new password';
  return <main className="sign-in">
    <section className="panel auth-panel" aria-labelledby="auth-heading">
      <div className="brand-mark" aria-hidden="true">SG</div>
      <p className="store-name">Shree Ganesh Prasad Traders</p>
      <h1 id="auth-heading">{heading}</h1>
      <form key={step} onSubmit={submit} className="form">
        <label>Email <input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        {step === 'reset' && <label>Six-digit code <input name="code" pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" required /></label>}
        {step !== 'request' && <label>{step === 'login' ? 'Password' : 'New password'} <input type="password" name="password" autoComplete={step === 'login' ? 'current-password' : 'new-password'} required minLength={step === 'reset' ? 12 : 1} maxLength={128} /></label>}
        {step === 'reset' && <label>Confirm password <input type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={128} /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        {feedback && <p role="status">{feedback}</p>}
        <button className="primary" disabled={pending}>{pending ? 'Please wait' : step === 'login' ? 'Sign in' : step === 'request' ? 'Send code' : 'Reset password'}</button>
      </form>
      {step === 'login'
        ? <button className="text-button" onClick={() => changeStep('request')}>Forgot password?</button>
        : <button className="text-button" onClick={() => changeStep('login')}>Back to sign in</button>}
      {step === 'reset' && <button className="text-button" onClick={() => changeStep('request')}>Request another code</button>}
    </section>
  </main>;
}
