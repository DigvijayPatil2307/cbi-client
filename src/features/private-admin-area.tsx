'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useResource } from '@/lib/use-resource';
import { AdminProfile, type Profile } from './admin-profile';
import { AdminUnlockDialog } from './admin-unlock-dialog';
import { ProfitReports } from './profit';
import { StaffManagement } from './staff-management';

type View = 'My Profile' | 'Profit & Reports';
type Props = {
  view: View;
  select: (view: View) => void;
  restore: boolean;
  staff: boolean;
  exit: () => void;
  switchAccount: () => Promise<void>;
  reset: () => void;
};

export function PrivateAdminArea({ view, select, restore, staff, exit, switchAccount, reset }: Props) {
  const [expires, setExpires] = useState<number>();
  const [checking, setChecking] = useState(restore && !staff);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!restore || staff) return;
    let active = true;
    api<{ remainingMs: number }>('auth/admin-access').then((value) => {
      if (active) setExpires(Date.now() + value.remainingMs);
    }, (failure) => {
      if (active && (!(failure instanceof ApiError) || failure.code !== 'ADMIN_LOCKED')) {
        setError('Could not verify Store Admin access. Enter your password again.');
      }
    }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [restore, staff]);

  useEffect(() => {
    const invalidate = () => setExpires(undefined);
    window.addEventListener('workspace-admin-locked', invalidate);
    const timer = expires ? window.setTimeout(invalidate, Math.max(0, expires - Date.now())) : undefined;
    return () => {
      window.removeEventListener('workspace-admin-locked', invalidate);
      window.clearTimeout(timer);
    };
  }, [expires]);

  if (checking) return <p role="status">Checking Store Admin access…</p>;
  if (staff || !expires || expires <= Date.now()) {
    return <>{error && <p className="error" role="alert">{error}</p>}
      <AdminUnlockDialog staff={staff} unlock={(remainingMs) => setExpires(Date.now() + remainingMs)}
        exit={exit} switchAccount={switchAccount} reset={reset} /></>;
  }
  return <div className="stack">
    <div className="row admin-navigation">
      <div className="tabs" aria-label="Store Admin area">
        <button aria-pressed={view === 'My Profile'} onClick={() => select('My Profile')}>Profile</button>
        <button aria-pressed={view === 'Profit & Reports'} onClick={() => select('Profit & Reports')}>Profit & Reports</button>
      </div>
      <button onClick={exit}>Lock admin area</button>
    </div>
    {view === 'Profit & Reports' ? <ProfitReports /> : <ProfileDetails reset={reset} />}
  </div>;
}

function ProfileDetails({ reset }: { reset: () => void }) {
  const profile = useResource<Profile>('profile');
  const [saved, setSaved] = useState<Profile>();
  const data = saved ?? profile.data;
  return <>
    {data ? <AdminProfile profile={data} saved={setSaved} signedOut={reset} /> :
      profile.error ? <div className="panel"><p className="error" role="alert">{profile.error}</p>
        <button onClick={profile.refresh}>Retry profile</button></div> : <p role="status">Loading profile…</p>}
    <StaffManagement />
  </>;
}
