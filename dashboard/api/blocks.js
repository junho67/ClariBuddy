import { loggedIn, sameOrigin } from '../lib/session.js';
import { server } from '../lib/server.js';

/**
 * GET    /api/blocks            blocked-off times, from yesterday on
 * POST   /api/blocks {startsAt, endsAt, note}  block a time (ms since 1970)
 * DELETE /api/blocks?id=...     unblock it
 */
export default async function handler(req, res) {
  if (!loggedIn(req)) {
    res.status(401).json({ error: 'Please log in again.', login: true });
    return;
  }
  try {
    if (req.method === 'GET') {
      res.status(200).json(await server('/api/admin/blocks'));
      return;
    }
    // Changes only from the dashboard page itself.
    if (!sameOrigin(req)) {
      res.status(403).json({ error: 'Cross-site request refused.' });
      return;
    }
    if (req.method === 'POST') {
      if (!String(req.headers['content-type']).startsWith('application/json')) {
        res.status(415).json({ error: 'Send JSON.' });
        return;
      }
      const { startsAt, endsAt, note } = req.body ?? {};
      if (!Number.isInteger(startsAt) || !Number.isInteger(endsAt)) {
        res.status(400).json({ error: 'Invalid request.' });
        return;
      }
      const body = JSON.stringify({ startsAt, endsAt, note: typeof note === 'string' ? note.slice(0, 120) : '' });
      res.status(201).json(await server('/api/admin/blocks', { method: 'POST', body }));
      return;
    }
    if (req.method === 'DELETE') {
      const id = new URL(req.url, 'http://x').searchParams.get('id') ?? '';
      if (!/^[a-f0-9]{20}$/.test(id)) {
        res.status(400).json({ error: 'Invalid request.' });
        return;
      }
      res.status(200).json(await server(`/api/admin/blocks/${id}`, { method: 'DELETE' }));
      return;
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    // As in bookings.js: a refusal from the ClariBuddy server is never the admin's login.
    const status = e.status === 401 || e.status === 403 ? 502 : e.status && e.status < 600 ? e.status : 502;
    res.status(status).json({ error: e.message });
  }
}
