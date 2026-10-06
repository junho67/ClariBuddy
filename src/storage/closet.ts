import type { HazelFur } from '../components/hazel/hazelSvg';
import { refreshHazelOutfit } from '../components/Mascot';
import { updateProfile } from '../online/presence';
import { buyFur, equipFur, type LocalState } from './localStore';

/**
 * Buying and wearing furs, with everything that has to follow: every Hazel on
 * screen re-dresses, and the practice room sees the new coat.
 */
async function wear(state: LocalState | null): Promise<LocalState | null> {
  if (!state) return null;
  await refreshHazelOutfit();
  void updateProfile({ fur: state.fur });
  return state;
}

export async function purchaseFur(fur: HazelFur, price: number): Promise<LocalState | null> {
  return wear(await buyFur(fur, price));
}

export async function wearFur(fur: HazelFur): Promise<LocalState | null> {
  return wear(await equipFur(fur));
}
