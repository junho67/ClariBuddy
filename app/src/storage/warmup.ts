import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayKey } from './localStore';

const KEY = 'claribuddy:warmup';

/** The day the learner last went through the warm-up, as todayKey() spells it. */
export async function loadWarmUpDay(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function saveWarmUpDay(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, todayKey());
  } catch {
    /* only a badge on the Drills tab; losing it costs nothing */
  }
}

export const warmedUpToday = (day: string | null) => day === todayKey();
