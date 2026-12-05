import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where the learner said they go to school, from onboarding. A school from
 * the list has an id; one typed in by hand has only a name. `alone` is the
 * "I'm practicing on my own" answer. It stays on this device.
 */
export type MySchool = { kind: 'school'; id?: string; name: string } | { kind: 'alone' };

const KEY = 'claribuddy:school';

export async function loadMySchool(): Promise<MySchool | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as MySchool) : null;
  } catch {
    return null;
  }
}

export async function saveMySchool(school: MySchool): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(school));
  } catch {
    /* only a label; losing it costs nothing */
  }
}
