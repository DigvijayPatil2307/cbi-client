import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

async function proxy(request: NextRequest, context: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await context.params;
  if (segments.some((segment) => !/^[a-zA-Z0-9-]+$/.test(segment))) {
    return Response.json({ error: { message: 'Unknown API path.' } }, { status: 404 });
  }
  const backend = (process.env.SERVER_API_URL ?? 'http://localhost:8080/api/v1').replace(/\/$/, '');
  const url = backend + '/' + segments.join('/') + request.nextUrl.search;
  const headers = new Headers();
  for (const name of ['content-type', 'cookie', 'origin', 'sec-fetch-site']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const upstream = await fetch(url, {
      method: request.method, headers, cache: 'no-store', redirect: 'manual',
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      signal: AbortSignal.timeout(25_000),
    });
    const outgoing = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of ['content-type', 'content-disposition', 'content-security-policy', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    for (const value of upstream.headers.getSetCookie()) outgoing.append('Set-Cookie', value);
    return new Response(upstream.body, { status: upstream.status, headers: outgoing });
  } catch {
    return Response.json({ error: { code: 'API_UNAVAILABLE', message: 'The billing API is unavailable. Start the backend and retry.' } }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH };
