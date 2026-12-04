import { loggedIn } from '../lib/session.js';
import { server } from '../lib/server.js';

/** GET /api/stats: app installs, accounts and lesson requests so far. */
export default async function handler(req, res) {
  if (!loggedIn(req)) {
    res.status(401).json({ error: 'Please log in again.', login: true });
    return;
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    res.status(200).json(await server('/api/admin/stats'));
  } catch (e) {
    // As in bookings.js: a refusal from the ClariBuddy server is never the admin's login.
    const status = e.status === 401 || e.status === 403 ? 502 : e.status && e.status < 600 ? e.status : 502;
    res.status(status).json({ error: e.message });
  }
}
