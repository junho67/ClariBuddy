import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { request, serverConfigured } from './client';

const KEY = 'claribuddy:install:v1';

/** 32 random hex digits. Only used to stop a retry counting twice. */
function randomId(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Tells the server once that this app was installed, so the teacher
 * dashboard can count installs. Sends a random install number and the
 * platform, without the session token, so it is not tied to an account.
 * Store builds on iOS and Android only: development and web don't count.
 * Offline, it tries again on the next launch.
 */
export async function reportInstall(): Promise<void> {
  if (__DEV__ || !serverConfigured || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return;
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved === 'sent') return;
    const id = saved ?? randomId();
    if (!saved) await AsyncStorage.setItem(KEY, id);
    await request('/api/installs', { method: 'POST', token: null, body: { id, platform: Platform.OS } });
    await AsyncStorage.setItem(KEY, 'sent');
  } catch {
    // Next launch tries again with the same number.
  }
}
