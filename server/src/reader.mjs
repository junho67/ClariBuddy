import Anthropic from '@anthropic-ai/sdk';
const MAX_PAGES = 10;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_B64 = 5 * 1024 * 1024;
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

export class BadRequest extends Error {}

export function contentFor(pages) {
  if (!Array.isArray(pages) || pages.length === 0) throw new BadRequest('No pages were sent.');
  if (pages.length > MAX_PAGES) throw new BadRequest(`Send at most ${MAX_PAGES} pages at a time.`);
  const pdfs = pages.filter((p) => p?.mediaType === 'application/pdf');
  if (pdfs.length && pages.length > 1) throw new BadRequest('Send one PDF, or photos — not both.');

  const blocks = pages.map((p, i) => {
    if (typeof p?.data !== 'string' || !p.data) throw new BadRequest('A page was empty.');
    if (p.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.data)) throw new BadRequest('A page was not valid base64.');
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

export async function readScore(pages, config, signal) {
  const client = new Anthropic({ maxRetries:0, timeout:120000,
    ...(config.anthropicWorkspaceId?{defaultHeaders:{'anthropic-workspace-id':config.anthropicWorkspaceId}}:{}) });
  // Streamed: a long score can take a while to write out, and a single
  // non-streamed request would hit the HTTP timeout first.
  const stream = client.beta.messages.stream({
    model: config.readerModel,
    max_tokens: 16000,
    // Reading every note right matters more than speed here.
    output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    // If the model declines, the API retries on a fallback model in the same call.
    system: SYSTEM,
    messages: [{ role: 'user', content: contentFor(pages) }],
  }, { signal });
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

