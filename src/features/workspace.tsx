'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { AdminAccess } from './admin-access';
import { Catalog } from './catalog';

type View = 'Business Overview' | 'Products & Suppliers';

export function Workspace() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('Business Overview');
  const [menu, setMenu] = useState(false);

  async function loadSession() {
    setError('');
    try {
      setEmail((await api<{ email: string }>('auth/session')).email);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) setEmail(null);
      else setError(failure instanceof Error ? failure.message : 'Could not load the workspace.');
    }
  }

  useEffect(() => { void loadSession(); }, []);

  async function logout() {
    try {
      await api('auth/logout', 'POST');
      setEmail(null);
      setView('Business Overview');
      setMenu(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not sign out.');
    }
  }

  if (email === undefined) return <main className="sign-in">
    {error ? <div className="panel"><p role="alert" className="error">{error}</p><button onClick={loadSession}>Try again</button></div> : <p role="status">Checking your session…</p>}
  </main>;
  if (!email) return <AdminAccess onLogin={setEmail} />;

  return <div className="shell">
    <aside className={menu ? 'sidebar open' : 'sidebar'} id="main-navigation">
      <div className="identity"><div className="brand-mark" aria-hidden="true">SG</div><strong>Shree Ganesh Prasad Traders</strong></div>
      <nav aria-label="Workspace">
        {(['Business Overview', 'Products & Suppliers'] as const).map((item) =>
          <button key={item} aria-current={view === item ? 'page' : undefined} onClick={() => { setView(item); setMenu(false); }}>{item}</button>,
        )}
      </nav>
      <div className="account"><span>Store admin</span><small>{email}</small><button onClick={logout}>Sign out</button></div>
    </aside>
    <main className="workspace">
      <header>
        <button className="mobile-menu" aria-expanded={menu} aria-controls="main-navigation" onClick={() => setMenu(!menu)}>Menu</button>
        <h1>{view}</h1>
      </header>
      <div className="content">
        {error && <p className="error" role="alert">{error}</p>}
        {view === 'Products & Suppliers'
          ? <Catalog />
          : <section className="panel"><h2>Get started</h2><p>Register the products and suppliers you use for inward purchases and billing.</p>
              <button className="primary" onClick={() => setView('Products & Suppliers')}>Open catalog</button></section>}
      </div>
    </main>
  </div>;
}
