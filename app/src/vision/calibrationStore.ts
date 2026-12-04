import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Calibration } from './fingerModel';

const KEY = 'claribuddy:fingercam:v3';

export async function loadCalibration(): Promise<Calibration | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Calibration;
    return parsed.version === 3 ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCalibration(cal: Calibration): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(cal));
}

export async function clearCalibration(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
