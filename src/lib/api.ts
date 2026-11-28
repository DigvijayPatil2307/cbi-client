export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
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
    const fieldErrors = payload?.error?.fieldErrors;
    const details = Array.isArray(fieldErrors) ? fieldErrors.map((entry) => entry.message).join(' ') : '';
    throw new ApiError(details || payload?.error?.message || 'Could not reach the server.', response.status);
  }
  return payload.data as T;
}
