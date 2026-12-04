import type { ImageSourcePropType } from 'react-native';
import type { IconName } from '../components/ui/Icon';

/**
 * The teacher on the 1:1 lesson page. Everything the bio says comes from
 * here, so it can be corrected in one place.
 *
 * Photos are portrait, cropped to 3:4, and take turns every few seconds.
 * The video is a short performance clip (about 12 s) that loops silently
 * until tapped for sound.
 */
export interface Teacher {
  name: string;
  /** Initials for the photo slot while there is no photo. */
  initials: string;
  role: string;
  /** Shown one after another in the photo slot. Empty shows the initials. */
  photos: ImageSourcePropType[];
  /** A require()d clip, or null to show "coming soon". */
  video: number | null;
  /** Each line is English text, translated through t(). */
  credentials: { icon: IconName; text: string }[];
}

export const TEACHER: Teacher = {
  name: 'Junho Choi',
  initials: 'JC',
  role: 'Clarinetist',
  photos: [
    require('../../assets/teacher/photo-1.jpg'),
    require('../../assets/teacher/photo-2.jpg'),
    require('../../assets/teacher/photo-3.jpg'),
  ],
  video: require('../../assets/teacher/performance.mp4'),
  credentials: [
    { icon: 'trophy', text: 'Invited to perform at Carnegie Hall and Lincoln Hall' },
    { icon: 'star', text: 'Winner of numerous international competition awards' },
    { icon: 'clarinet', text: '7 years on the clarinet' },
  ],
};
