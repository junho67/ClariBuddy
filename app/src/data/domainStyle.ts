import type { IconName } from '../components/ui/Icon';
import type { DomainId } from './curriculum';

/** One icon and one colour per practice area, used on every screen. */
export const DOMAIN_ICON: Record<DomainId, IconName> = {
  fingering: 'hand',
  reading: 'note',
  rhythm: 'clef',
  tone: 'breath',
  expression: 'spark',
};

export const DOMAIN_COLOR: Record<DomainId, string> = {
  fingering: '#C9A7FF',
  reading: '#7CC4FF',
  rhythm: '#FFB86B',
  tone: '#6EE7B7',
  expression: '#FF9EC4',
};

/** Each unit's colour, in teaching order — the path banners and the course page share it. */
export const UNIT_COLORS = ['#FFD23F', '#7CC4FF', '#C9A7FF', '#6EE7B7'];
