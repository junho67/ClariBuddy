import { clearedCookie, credentialsMatch, sameOrigin, sessionCookie } from '../lib/session.js';

/** POST {user, pass} logs in; DELETE logs out. */
export default async function handler(req, res) {
  if (!sameOrigin(req)) {
    res.status(403).json({ error: 'Cross-site request refused.' });
    return;
  }
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearedCookie());
    res.status(200).json({ ok: true });
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, DELETE');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  const { user, pass } = req.body ?? {};
  const ok = typeof user === 'string' && typeof pass === 'string' && credentialsMatch(user.trim(), pass);
  // Slow every attempt down a little; there is no shared store to count failures in.
  await new Promise((r) => setTimeout(r, ok ? 150 : 900));
  if (!ok) {
    res.status(401).json({ error: 'Wrong ID or password.' });
    return;
  }
  res.setHeader('Set-Cookie', sessionCookie());
  res.status(200).json({ ok: true });
}
