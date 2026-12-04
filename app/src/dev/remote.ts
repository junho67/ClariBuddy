import AsyncStorage from '@react-native-async-storage/async-storage';
import { DevSettings } from 'react-native';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/types';

/**
 * Development only. Lets a script on the dev machine drive the simulator:
 * the app polls a local control server and runs whatever it is told
 * (go to a screen, switch tab, go back, patch saved state and reload).
 * Never started in a release build (see RootNavigator).
 */
const URL = 'http://localhost:8799';

interface Command {
  seq: number;
  type?: 'nav' | 'tab' | 'back' | 'reset' | 'state' | 'storage' | 'reload';
  screen?: string;
  params?: object;
  /** For `state`: merged into the saved app state. For `storage`: key → value (null removes). */
  patch?: Record<string, unknown>;
}

export function startDevRemote(nav: NavigationContainerRefWithCurrent<RootStackParamList>) {
  let last = -1;
  const go = nav.navigate as unknown as (name: string, params?: object) => void;
  const run = async (c: Command) => {
    if (c.type === 'nav' && c.screen) go(c.screen, c.params);
    else if (c.type === 'tab' && c.screen) go('Home', { screen: c.screen, level: 'beginner' });
    else if (c.type === 'back' && nav.canGoBack()) nav.goBack();
    else if (c.type === 'reset' && c.screen) nav.reset({ index: 0, routes: [{ name: c.screen as never, params: c.params as never }] });
    else if (c.type === 'state' && c.patch) {
      const raw = await AsyncStorage.getItem('claribuddy:v1');
      await AsyncStorage.setItem('claribuddy:v1', JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...c.patch }));
      DevSettings.reload();
    } else if (c.type === 'storage' && c.patch) {
      for (const [k, v] of Object.entries(c.patch)) {
        if (v === null) await AsyncStorage.removeItem(k);
        else await AsyncStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
      DevSettings.reload();
    } else if (c.type === 'reload') DevSettings.reload();
  };
  const timer = setInterval(async () => {
    try {
      const res = await fetch(`${URL}/cmd?ack=${last}`);
      const c = (await res.json()) as Command;
      if (last === -1) {
        // Whatever was queued before this launch is stale.
        last = c.seq;
        return;
      }
      if (c.seq === last || !nav.isReady()) return;
      last = c.seq;
      await run(c);
      void fetch(`${URL}/cmd?ack=${last}`).catch(() => {});
    } catch {
      /* no control server running: nothing to do */
    }
  }, 400);
  return () => clearInterval(timer);
}
