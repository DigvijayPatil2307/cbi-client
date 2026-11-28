'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { message } from '@/lib/business';
import { contactError, requiredText } from '@/lib/form-validation';

export type Profile = { email: string; role: string; displayName: string; phone: string; photo: string | null };

export function ProfileAvatar({ profile }: { profile?: Profile }) {
  const initials = (profile?.displayName || 'Store Admin').split(/\s+/u).slice(0, 2).map((word) => Array.from(word)[0]).join('');
  return profile?.photo
    ? <img className="profile-avatar" alt="" src={'data:image/jpeg;base64,' + profile.photo} />
    : <span className="profile-avatar avatar-placeholder" aria-hidden="true">{initials}</span>;
}

async function preparePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8_000_000) {
    throw new Error('Choose a JPEG, PNG or WebP image under 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare the photo.');
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    for (const quality of [0.84, 0.65, 0.48]) {
      const encoded = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (encoded && encoded.length <= 65536) return encoded;
    }
    throw new Error('This photo is too large after resizing. Choose another image.');
  } finally { bitmap.close(); }
}

export function AdminProfile({ profile, saved, signedOut }: {
  profile: Profile; saved: (value: Profile) => void; signedOut: () => void;
}) {
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const preview = photo === undefined ? profile.photo : photo;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const invalid = requiredText(String(fields.get('displayName') ?? ''), 'Display name') ||
      contactError(String(fields.get('phone') ?? ''), true);
    if (invalid) { setError(invalid); setFeedback(''); return; }
    setSaving(true); setError(''); setFeedback('');
    try {
      saved(await api<Profile>('profile', 'PATCH', {
        displayName: fields.get('displayName'), phone: fields.get('phone'), photo,
      }));
      setPhoto(undefined);
      setFeedback('Profile saved.');
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  }

  return <div className="profile-grid">
    <section className="panel">
      <h2>Personal details</h2>
      <form className="form" onSubmit={saveProfile}>
        <fieldset className="form" disabled={saving || preparing}>
          <div className="profile-photo-row"><ProfileAvatar profile={{ ...profile, photo: preview }} />
            <div><strong>{profile.displayName}</strong><p>JPEG, PNG or WebP · Up to 8 MB</p></div>
            {preview && <button type="button" onClick={() => setPhoto(null)}>Remove photo</button>}
          </div>
          <label>Profile photo <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file) return;
            setPreparing(true); setError(''); setFeedback('');
            try { setPhoto(await preparePhoto(file)); }
            catch (failure) { setError(message(failure)); }
            finally { setPreparing(false); }
          }} /></label>
          <label>Display name <input name="displayName" defaultValue={profile.displayName} maxLength={80} required /></label>
          <label>Contact phone <input name="phone" type="tel" defaultValue={profile.phone} maxLength={30} /></label>
          <label>Sign-in email <input type="email" readOnly value={profile.email} /></label>
          <label>Role <input readOnly value={profile.role} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          {feedback && <p role="status">{feedback}</p>}
          <button className="primary">{preparing ? 'Preparing photo…' : saving ? 'Saving…' : 'Save profile'}</button>
        </fieldset>
      </form>
    </section>
    <ChangePassword signedOut={signedOut} />
  </div>;
}

function ChangePassword({ signedOut }: { signedOut: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (fields.newPassword !== fields.confirmation) {
      setError('The new passwords must match.');
      return;
    }
    setPending(true); setError('');
    try { await api('auth/change-password', 'POST', fields); signedOut(); }
    catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }

  return <section className="panel">
    <h2>Change password</h2>
    <p>Use at least 12 characters. Saving signs you out on all devices.</p>
    <form className="form" onSubmit={submit}>
      <fieldset className="form" disabled={pending}>
        <label>Current password <input type="password" name="currentPassword" autoComplete="current-password" maxLength={128} required /></label>
        <label>New password <input type="password" name="newPassword" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label>Confirm new password <input type="password" name="confirmation" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">{pending ? 'Updating…' : 'Update password'}</button>
      </fieldset>
    </form>
  </section>;
}
