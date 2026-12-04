/** Calls the ClariBuddy server's admin API with the shared token. */
export async function server(path, init = {}) {
  const base = (process.env.API_URL ?? '').replace(/\/$/, '');
  const token = process.env.ADMIN_TOKEN;
  if (!base || !token) throw Object.assign(new Error('API_URL and ADMIN_TOKEN must be set.'), { status: 503 });
  const res = await fetch(base + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error ?? body.message ?? `Server returned ${res.status}`), { status: res.status });
  return body;
}
