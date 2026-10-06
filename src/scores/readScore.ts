import { unzipSync, strFromU8 } from 'fflate';
import { parseMusicXml } from './musicxml';
import { parseMidi } from './midi';
import { ScoreImportError, type RawScore } from './types';

const EXTENSIONS = ['.musicxml', '.xml', '.mxl', '.mid', '.midi'];

/** Reads a score file's bytes, deciding the format by content first and name second. */
export function readScore(fileName: string, bytes: Uint8Array): RawScore {
  const lower = fileName.toLowerCase();
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
  const isMidi = String.fromCharCode(...bytes.subarray(0, 4)) === 'MThd';

  if (isMidi) return parseMidi(bytes);
  if (isZip || lower.endsWith('.mxl')) return parseMusicXml(unzipMxl(bytes));
  if (EXTENSIONS.some((ext) => lower.endsWith(ext)) || looksLikeXml(bytes)) {
    return parseMusicXml(decodeText(bytes));
  }
  if (lower.endsWith('.pdf') || /\.(png|jpe?g|heic)$/.test(lower)) {
    throw new ScoreImportError(
      'PDFs and photos can’t be read yet. Export the score as MusicXML (.musicxml / .mxl) or MIDI (.mid) from MuseScore, Finale, Sibelius or Dorico.'
    );
  }
  throw new ScoreImportError('Choose a MusicXML (.musicxml, .mxl) or MIDI (.mid) file.');
}

function looksLikeXml(bytes: Uint8Array): boolean {
  return /^\s*(﻿)?<\?xml|^\s*<!DOCTYPE score/i.test(decodeText(bytes.subarray(0, 400)));
}

/**
 * A compressed .mxl is a zip whose META-INF/container.xml names the score
 * inside it.
 */
function unzipMxl(bytes: Uint8Array): string {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new ScoreImportError('This .mxl file couldn’t be opened.');
  }
  const container = files['META-INF/container.xml'];
  const root = container && /full-path\s*=\s*"([^"]+)"/.exec(strFromU8(container))?.[1];
  const entry =
    (root && files[root]) ??
    Object.entries(files).find(([name]) => !name.startsWith('META-INF/') && /\.(xml|musicxml)$/i.test(name))?.[1];
  if (!entry) throw new ScoreImportError('No score was found inside this .mxl file.');
  return decodeText(entry);
}

/** UTF-8, or UTF-16 when the file starts with its byte-order mark (older Finale exports). */
function decodeText(bytes: Uint8Array): string {
  const le = bytes[0] === 0xff && bytes[1] === 0xfe;
  const be = bytes[0] === 0xfe && bytes[1] === 0xff;
  if (!le && !be) return strFromU8(bytes);
  let s = '';
  for (let i = 2; i + 1 < bytes.length; i += 2) {
    s += String.fromCharCode(le ? bytes[i] | (bytes[i + 1] << 8) : (bytes[i] << 8) | bytes[i + 1]);
  }
  return s;
}
