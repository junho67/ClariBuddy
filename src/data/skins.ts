import type { HazelFur } from '../components/hazel/hazelSvg';

/**
 * Hazel's closet: furs bought with XP.
 *
 * XP is earned by practising, so prices are set in runs: a lesson or drill
 * gives 10–15, a guide 5. A common fur is a few days of practice, the
 * legendary one a few weeks.
 */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Skin {
  fur: HazelFur;
  name: string;
  price: number;
  rarity: Rarity;
}

export const SKINS: Skin[] = [
  { fur: 'classic', name: 'Classic', price: 0, rarity: 'common' },
  { fur: 'grey', name: 'Grey', price: 50, rarity: 'common' },
  { fur: 'cocoa', name: 'Cocoa', price: 50, rarity: 'common' },
  { fur: 'red', name: 'Fox Red', price: 120, rarity: 'rare' },
  { fur: 'snow', name: 'Snow', price: 120, rarity: 'rare' },
  { fur: 'golden', name: 'Golden', price: 150, rarity: 'rare' },
  { fur: 'mint', name: 'Mint', price: 250, rarity: 'epic' },
  { fur: 'rose', name: 'Rose', price: 250, rarity: 'epic' },
  { fur: 'lavender', name: 'Lavender', price: 250, rarity: 'epic' },
  { fur: 'midnight', name: 'Midnight', price: 500, rarity: 'legendary' },
];

export const SKIN_BY_FUR = Object.fromEntries(SKINS.map((s) => [s.fur, s])) as Record<HazelFur, Skin>;

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#98A2B3',
  rare: '#5BA8FF',
  epic: '#C9A7FF',
  legendary: '#FFB86B',
};
