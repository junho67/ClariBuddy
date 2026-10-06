import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';
import { readScore } from './readScore';
import type { RawScore } from './types';

export interface PickedScore {
  fileName: string;
  score: RawScore;
}

/**
 * Lets the learner choose a score file and reads it.
 *
 * Returns null when the picker is dismissed. Throws ScoreImportError with a
 * message fit to show when the file can't be used.
 */
export async function pickScore(): Promise<PickedScore | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // MusicXML and MIDI have no MIME type every platform agrees on, so the
    // picker shows everything and the extension decides below.
    type: '*/*',
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const bytes =
    Platform.OS === 'web' && asset.file
      ? new Uint8Array(await asset.file.arrayBuffer())
      : await new FsFile(asset.uri).bytes();
  return { fileName: asset.name, score: readScore(asset.name, bytes) };
}
