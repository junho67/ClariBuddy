/**
 * ClariBuddy score reader: turns a photo or PDF of sheet music into notes.
 *
 * The app can't hold an API key, so it sends the pages here and this asks
 * Claude to read them. The answer is the melody in a compact text form (see
 * SYSTEM below), which the app parses with src/scores/vision.ts and then runs
 * through the same convert/edit path as a MusicXML import.
 *
 * Protocol (HTTP, JSON):
 *   POST /read   { pages: [{ mediaType, data }] }   data is base64; one PDF,
 *                                                    or up to 10 page images
 *     200 → { title, composer, tempo, timeSignature, parts: [{ name, bbClarinet, measures: string[] }] }
 *     4xx/5xx → { error }                           message fit to show
 *   GET /health → { ok: true }
 *
 * Run: ANTHROPIC_API_KEY=... npm run reader      (PORT=8788 by default)
 */
import http from 'node:http';
import Anthropic from '@anthropic-ai/sdk';

const PORT = Number(process.env.READER_PORT ?? process.env.PORT ?? 8788);
const MAX_BODY = 30 * 1024 * 1024;
const MAX_PAGES = 10;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
/** The API's per-image limit, measured on the base64 text. */
const MAX_IMAGE_B64 = 5 * 1024 * 1024;

const client = new Anthropic();

const SYSTEM = `You transcribe printed or handwritten sheet music into a compact text form so a clarinet practice app can teach it.

For every part (staff or instrument) in the score, write each measure as one string of space-separated tokens, in order:
  <pitch><duration>[.][3][~]   a note, e.g. E5q  F#4e.  Bb3h  C6s~
  r<duration>[.][3]            a rest, e.g. rq  rh.  rw

pitch: letter A-G, optional # or b, then the octave number, where C4 is middle C. Apply the key signature and any accidentals in the bar, so every pitch is spelled out exactly as it sounds on the page's own staff (written pitch, not transposed).
duration: w whole, h half, q quarter, e eighth, s sixteenth. "." makes it dotted. "3" marks a triplet member. "~" means tied to the next note.
For chords, write only the top note. Ignore grace notes, lyrics, dynamics and fingering numbers. Write repeats out only once, as printed.
For a piano or other two-staff instrument, transcribe only the upper staff as that part.

Also report: the title and composer if printed, the tempo in quarter notes per minute if marked as a number, the first time signature, and for each part whether it is written for B-flat clarinet (its name says "Clarinet in Bb"/"Klarinette in B"/"Cl. in Si♭" or similar).

If a measure is unreadable, give your best reading rather than skipping it, so the bar count stays right. If the image is not sheet music at all, return an empty parts list.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'composer', 'tempo', 'timeSignature', 'parts'],
  properties: {
    title: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    composer: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    tempo: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    timeSignature: { type: 'string' },
    parts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'bbClarinet', 'measures'],
        properties: {
          name: { type: 'string' },
          bbClarinet: { type: 'boolean' },
          measures: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

class BadRequest extends Error {}

function contentFor(pages) {
  if (!Array.isArray(pages) || pages.length === 0) throw new BadRequest('No pages were sent.');
  if (pages.length > MAX_PAGES) throw new BadRequest(`Send at most ${MAX_PAGES} pages at a time.`);
  const pdfs = pages.filter((p) => p?.mediaType === 'application/pdf');
  if (pdfs.length && pages.length > 1) throw new BadRequest('Send one PDF, or photos — not both.');

  const blocks = pages.map((p, i) => {
    if (typeof p?.data !== 'string' || !p.data) throw new BadRequest('A page was empty.');
    if (p.mediaType === 'application/pdf') {
      return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.data } };
    }
    if (!IMAGE_TYPES.has(p.mediaType)) {
      throw new BadRequest('Photos must be JPEG or PNG. On iPhone, set Camera → Formats → Most Compatible, or take the photo in the app.');
    }
    if (p.data.length > MAX_IMAGE_B64) throw new BadRequest(`Page ${i + 1} is too large. Try a smaller photo.`);
    return { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.data } };
  });
  const label = pdfs.length ? 'this PDF' : pages.length > 1 ? `these ${pages.length} pages, in order` : 'this page';
  return [...blocks, { type: 'text', text: `Transcribe ${label}.` }];
}

async function read(pages) {
  // Streamed: a long score can take a while to write out, and a single
  // non-streamed request would hit the HTTP timeout first.
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 64000,
    // Reading every note right matters more than speed here.
    output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } },
    // If the model declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    messages: [{ role: 'user', content: contentFor(pages) }],
  });
  const message = await stream.finalMessage();

  if (message.stop_reason === 'refusal') throw new Error('The score reader declined this image.');
  if (message.stop_reason === 'max_tokens') throw new Error('This score is too long to read in one go. Try fewer pages.');
  const text = message.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error('The score reader’s answer was garbled. Try again.');
  }
  if (!result.parts?.length) throw new BadRequest('No sheet music was found in this image.');
  return result;
}

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    // The web build is served from another port, and phones come in over the LAN.
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new BadRequest('The upload is too large.'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/read') return send(res, 404, { error: 'Not found' });

  const started = Date.now();
  try {
    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch (e) {
      throw e instanceof BadRequest ? e : new BadRequest('The request was not valid JSON.');
    }
    const result = await read(body.pages);
    console.log(`read ${body.pages.length} page(s) → ${result.parts.length} part(s) in ${Date.now() - started} ms`);
    send(res, 200, result);
  } catch (e) {
    if (e instanceof BadRequest) return send(res, 400, { error: e.message });
    if (e instanceof Anthropic.AuthenticationError) {
      console.error('reader: API key rejected — set ANTHROPIC_API_KEY');
      return send(res, 503, { error: 'The score reader isn’t set up yet (no API key).' });
    }
    if (e instanceof Anthropic.RateLimitError) return send(res, 503, { error: 'The score reader is busy. Try again in a minute.' });
    if (e instanceof Anthropic.BadRequestError) {
      console.error('reader: API rejected the request:', e.message);
      return send(res, 400, { error: 'This file couldn’t be read. Try a clearer photo or a smaller PDF.' });
    }
    if (e instanceof Anthropic.APIError) {
      console.error(`reader: API error ${e.status}:`, e.message);
      return send(res, 502, { error: 'The score reader had a problem. Try again.' });
    }
    if (e instanceof Anthropic.AnthropicError) {
      // Raised before any request is made: no credentials found.
      console.error('reader: not configured —', e.message);
      return send(res, 503, { error: 'The score reader isn’t set up yet (no API key).' });
    }
    console.error('reader:', e);
    send(res, 500, { error: e instanceof Error ? e.message : 'Something went wrong.' });
  }
});

server.listen(PORT, () => {
  console.log(`score reader on http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.warn('warning: ANTHROPIC_API_KEY is not set; reads will fail until it is.');
  }
});
