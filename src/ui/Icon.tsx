import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { colors } from './theme';

const FEATHER = {
  back: 'chevron-left',
  calendar: 'calendar',
  check: 'check',
  close: 'x',
  file: 'file-text',
  forward: 'chevron-right',
  list: 'list',
  menu: 'more-vertical',
  people: 'users',
  plus: 'plus',
  search: 'search',
  share: 'share-2',
} as const;

const MATERIAL = {
  download: 'arrow-collapse-down',
  fingerprint: 'fingerprint',
  settings: 'tune-variant',
  upload: 'arrow-collapse-up',
} as const;

export type IconName = keyof typeof FEATHER | keyof typeof MATERIAL;

interface Props {
  name: IconName;
  size?: number;
  color?: string;
}

/** The app's icons. They only repeat words beside them, so screen readers skip them. */
export default function Icon({ name, size = 20, color = colors.ink }: Props) {
  const shared = {
    size,
    color,
    allowFontScaling: false,
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  } as const;
  return name in MATERIAL ? (
    <MaterialCommunityIcons name={MATERIAL[name as keyof typeof MATERIAL]} {...shared} />
  ) : (
    <Feather name={FEATHER[name as keyof typeof FEATHER]} {...shared} />
  );
}
