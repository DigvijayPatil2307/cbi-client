export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api/backend/' + path, {
    method, cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !['auth/login', 'auth/session', 'auth/forgot-password', 'auth/reset-password'].includes(path)) {
      window.dispatchEvent(new Event('workspace-session-expired'));
    }
    if (payload?.error?.code === 'ADMIN_LOCKED' && path !== 'auth/admin-access') window.dispatchEvent(new Event('workspace-admin-locked'));
    const fieldErrors = payload?.error?.fieldErrors;
    const details = Array.isArray(fieldErrors) ? fieldErrors.map((entry) => entry.message).join(' ') : '';
    throw new ApiError(details || payload?.error?.message || 'Could not reach the server.', response.status, payload?.error?.code);
  }
  return payload.data as T;
}
