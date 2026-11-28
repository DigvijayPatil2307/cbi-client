'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { AdminAccess, type WorkspaceSession } from './admin-access';
import { StoreLogo } from '@/components/store-logo';
import { Catalog } from './catalog';
import { BillingHistory } from './billing-history';
import { Dues } from './dues';
import { Expenses } from './expenses';
import { Dashboard, Inventory } from './inventory';
import { PrivateAdminArea } from './private-admin-area';
import { Purchases } from './purchases';
import { Sales } from './sales';

const routes = {
  'Business Overview': 'dashboard',
  'Create Bill': 'sales',
  'Payments & Dues': 'payments',
  'Billing History': 'history',
  'Products & Suppliers': 'catalog',
  Purchases: 'purchases',
  'Inventory & Stock': 'inventory',
  'Shop Expenses': 'expenses',
  'Profit & Reports': 'reports',
  'My Profile': 'profile',
} as const;
type View = keyof typeof routes;
const views = Object.keys(routes) as View[];
const isPrivate = (view: View): view is 'My Profile' | 'Profit & Reports' => view === 'My Profile' || view === 'Profit & Reports';
const hasCosts = (view: View) => view === 'Purchases' || view === 'Shop Expenses';

export function Workspace() {
  const [session, setSession] = useState<WorkspaceSession | null | undefined>(undefined);
  const currentSession = useRef<WorkspaceSession | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('Business Overview');
  const currentView = useRef<View>('Business Overview');
  const [restore, setRestore] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<number>();
  const [signInNotice, setSignInNotice] = useState('');

  function setIdentity(identity: WorkspaceSession | null) {
    currentSession.current = identity;
    setSession(identity);
  }

  async function loadSession() {
    setError('');
    try { setIdentity(await api<WorkspaceSession>('auth/session')); }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) setIdentity(null);
      else setError(failure instanceof Error ? failure.message : 'Could not load the workspace.');
    }
  }

  function changeView(next: View, resume = false) {
    if (isPrivate(currentView.current) && !isPrivate(next) && currentSession.current?.role === 'ADMIN') {
      void api('auth/admin-lock', 'POST').catch(() => setError('The admin view is closed. Server lock could not be confirmed.'));
    }
    currentView.current = next;
    setRestore(resume);
    setView(next);
  }

  useEffect(() => {
    void loadSession();
    const syncRoute = (resume: boolean) => {
      const url = new URL(location.href);
      changeView(views.find((item) => routes[item] === url.searchParams.get('view')) ?? 'Business Overview', resume);
      setSearch('');
      setSelectedInvoice(Number(url.searchParams.get('invoice')) || undefined);
      setMenu(false);
    };
    const back = () => syncRoute(false);
    const expired = () => { setRestore(false); setIdentity(null); };
    syncRoute(true);
    window.addEventListener('popstate', back);
    window.addEventListener('workspace-session-expired', expired);
    return () => {
      window.removeEventListener('popstate', back);
      window.removeEventListener('workspace-session-expired', expired);
    };
  }, []);

  function open(next: View, invoice?: number, query = '') {
    if (hasCosts(next) && currentSession.current?.role === 'STAFF') return;
    const params = new URLSearchParams({ view: routes[next] });
    if (invoice) params.set('invoice', String(invoice));
    window.history.pushState(null, '', '?' + params);
    changeView(next);
    setSearch(query);
    setSelectedInvoice(invoice);
    setMenu(false);
  }

  function quickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('search') || '').trim();
    if (query) open('Billing History', undefined, query);
  }

  async function logout() {
    try {
      await api('auth/logout', 'POST');
      setIdentity(null);
      open('Business Overview');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not sign out.'); }
  }

  async function switchAccount() {
    await api('auth/logout', 'POST');
    setRestore(false);
    setIdentity(null);
  }

  function afterReset() {
    setSignInNotice('Password updated. Sign in with your new password.');
    setRestore(false);
    setIdentity(null);
  }

  if (session === undefined) return <main className="sign-in">
    {error ? <div className="panel"><p role="alert" className="error">{error}</p><button onClick={loadSession}>Try again</button></div>
      : <p role="status">Checking your session?</p>}
  </main>;
  if (!session) return <AdminAccess adminOnly={isPrivate(view)} notice={signInNotice} onLogin={(identity) => {
    setSignInNotice(''); setError(''); setIdentity(identity);
  }} />;

  const admin = session.role === 'ADMIN';
  const activeView = !admin && hasCosts(view) ? 'Business Overview' : view;
  const privateView = isPrivate(activeView);
  const screens = {
    'Business Overview': <Dashboard open={open} />,
    'Create Bill': <Sales />,
    'Payments & Dues': <Dues key={selectedInvoice} initialInvoice={selectedInvoice} />,
    'Billing History': <BillingHistory key={search} initialSearch={search} />,
    'Products & Suppliers': <Catalog admin={admin} />,
    Purchases: <Purchases />,
    'Inventory & Stock': <Inventory admin={admin} />,
    'Shop Expenses': <Expenses />,
  };
  return <div className="shell">
    <aside className={menu ? 'sidebar open' : 'sidebar'} id="main-navigation">
      <StoreLogo />
      <nav aria-label="Workspace">
        {views.filter((item) => !isPrivate(item) && (admin || !hasCosts(item))).map((item) =>
          <button key={item} aria-current={activeView === item ? 'page' : undefined} onClick={() => open(item)}>{item}</button>,
        )}
      </nav>
      <div className="account">
        <button className="profile-link" aria-current={privateView ? 'page' : undefined} onClick={() => open('My Profile')}>
          <span className="profile-avatar avatar-placeholder" aria-hidden="true">A</span><span>Store Admin<small>My Profile</small></span>
        </button>
        <small>{session.email}</small><button onClick={logout}>Sign out</button>
      </div>
    </aside>
    <main className="workspace">
      <header>
        <button className="mobile-menu" aria-expanded={menu} aria-controls="main-navigation" onClick={() => setMenu(!menu)}>Menu</button>
        <h1>{privateView ? 'Store Admin' : activeView}</h1>
        <div className="header-actions">
          <form className="header-search" onSubmit={quickSearch}><input name="search" aria-label="Search customer name, phone or address" placeholder="Search customer invoices" maxLength={400} /></form>
          {admin && <button onClick={() => open('Purchases')}>+ Purchase</button>}
          <button className="primary" onClick={() => open('Create Bill')}>+ New bill</button>
        </div>
      </header>
      <div className="content">
        {error && <p className="error" role="alert">{error}</p>}
        {privateView ? <PrivateAdminArea view={activeView} select={open} restore={restore} staff={!admin}
          exit={() => open('Business Overview')} switchAccount={switchAccount} reset={afterReset} /> : screens[activeView]}
      </div>
    </main>
  </div>;
}
