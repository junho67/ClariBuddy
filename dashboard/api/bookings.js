import { loggedIn, sameOrigin } from '../lib/session.js';
import { server } from '../lib/server.js';

const STATUSES = new Set(['requested', 'confirmed', 'rejected', 'completed']);

/**
 * GET  /api/bookings            every booking
 * POST /api/bookings {id,status} change one booking's status
 */
export default async function handler(req, res) {
  if (!loggedIn(req)) {
    // \`login: true\` tells the page to show the login screen. Only this case
    // sets it, so a server-side failure can never send the page into a reload loop.
    res.status(401).json({ error: 'Please log in again.', login: true });
    return;
  }
  try {
    if (req.method === 'GET') {
      res.status(200).json(await server('/api/admin/bookings'));
      return;
    }
    if (req.method === 'POST') {
      // Only the dashboard page itself may change a booking.
      if (!sameOrigin(req)) {
        res.status(403).json({ error: 'Cross-site request refused.' });
        return;
      }
      if (!String(req.headers['content-type']).startsWith('application/json')) {
        res.status(415).json({ error: 'Send JSON.' });
        return;
      }
      const { id, status } = req.body ?? {};
      if (typeof id !== 'string' || !/^[a-z0-9]{8,40}$/.test(id) || !STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid request.' });
        return;
      }
      res.status(200).json(await server(`/api/admin/bookings/${id}`, { method: 'POST', body: JSON.stringify({ status }) }));
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    // A refusal from the ClariBuddy server (e.g. a wrong or missing admin
    // token) is a server problem, not the teacher's login, so it is never
    // passed on as 401/403.
    const status = e.status === 401 || e.status === 403 ? 502 : e.status && e.status < 600 ? e.status : 502;
    res.status(status).json({ error: e.message });
  }
}
