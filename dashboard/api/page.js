import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loggedIn } from '../lib/session.js';

const read = (name) => readFileSync(join(process.cwd(), 'pages', name), 'utf8');
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "connect-src 'self'",
  "img-src data:",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ');

/** The dashboard when logged in, otherwise the login screen. */
export default function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', CSP);
  res.status(200).send(read(loggedIn(req) ? 'dashboard.html' : 'login.html'));
}
