import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File as FsFile } from 'expo-file-system';
import { visionToRaw, type VisionScore } from './vision';
import { ScoreImportError, type RawScore } from './types';
import type { PickedScore } from './pickScore';

/**
 * Photos and PDFs of sheet music, read by the score reader server
 * (server/omr-server.mjs), which asks Claude to transcribe them.
 */

export interface Page {
  mediaType: string;
  /** Base64, no data: prefix. */
  data: string;
}

export interface PickedPages {
  fileName: string;
  pages: Page[];
}

const MAX_PAGES = 10;
const READER_PORT = 8788;

/**
 * Where the reader runs. EXPO_PUBLIC_READER_URL wins; otherwise the machine
 * serving the app in development (which is where `npm run reader` runs too),
 * so a phone on the same Wi-Fi finds it without any setup.
 */
export function readerUrl(): string {
  const env = process.env.EXPO_PUBLIC_READER_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof location !== 'undefined') return `http://${location.hostname}:${READER_PORT}`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${READER_PORT}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function webBase64(uri: string): Promise<string> {
  const res = await fetch(uri);
  return bytesToBase64(new Uint8Array(await res.arrayBuffer()));
}

/** Photos of pages. `camera` takes one; otherwise several from the library, in the order tapped. */
export async function pickPhotos(camera: boolean): Promise<PickedPages | null> {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new ScoreImportError('Camera access is off. Turn it on in Settings to photograph a score.');
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    // Below 1, iOS re-encodes to JPEG, which the reader accepts and keeps
    // pages under its size limit.
    quality: 0.7,
    base64: Platform.OS !== 'web',
    allowsMultipleSelection: !camera,
    selectionLimit: MAX_PAGES,
    orderedSelection: true,
  };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets.length) return null;

  const pages: Page[] = [];
  for (const a of result.assets.slice(0, MAX_PAGES)) {
    const data = a.base64 ?? (await webBase64(a.uri));
    pages.push({ mediaType: a.mimeType ?? 'image/jpeg', data });
  }
  const first = result.assets[0];
  const fileName = first.fileName ?? (camera ? 'Photo' : 'Photos');
  return { fileName: pages.length > 1 ? `${pages.length} photos` : fileName, pages };
}

export async function pickPdf(): Promise<PickedPages | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const data =
    Platform.OS === 'web' && asset.file
      ? bytesToBase64(new Uint8Array(await asset.file.arrayBuffer()))
      : await new FsFile(asset.uri).base64();
  return { fileName: asset.name, pages: [{ mediaType: 'application/pdf', data }] };
}

/** Sends pages to the reader. Takes from a few seconds to a minute or more for a long score. */
export async function readPages(picked: PickedPages): Promise<PickedScore> {
  let res: Response;
  try {
    res = await fetch(`${readerUrl()}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pages: picked.pages }),
    });
  } catch {
    throw new ScoreImportError(
      `Can’t reach the score reader at ${readerUrl()}. Start it with "npm run reader" on your computer, on the same Wi-Fi.`
    );
  }
  const body = (await res.json().catch(() => null)) as (VisionScore & { error?: string }) | null;
  if (!res.ok || !body || body.error) {
    throw new ScoreImportError(body?.error ?? `The score reader failed (${res.status}).`);
  }
  const score: RawScore = visionToRaw(body);
  return { fileName: picked.fileName, score };
}
