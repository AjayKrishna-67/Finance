import { AnekLatin_400Regular } from '@expo-google-fonts/anek-latin/400Regular';
import { AnekLatin_500Medium } from '@expo-google-fonts/anek-latin/500Medium';
import { AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin/600SemiBold';
import { AnekLatin_700Bold } from '@expo-google-fonts/anek-latin/700Bold';
import { AnekLatin_800ExtraBold } from '@expo-google-fonts/anek-latin/800ExtraBold';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFonts } from 'expo-font';

export const colors = {
  ground: '#EEF3EC',
  paper: '#FCFDFB',
  ink: '#1A2250',
  /** Ink while pressed. */
  inkPressed: '#2C3772',
  text2: '#4A5273',
  muted: '#5E6787',
  /** Secondary text on ink. */
  onInk2: '#D5DBF0',

  toPay: '#B3440B',
  paid: '#0A6B5C',
  paidTint: '#D9ECE5',
  teal: '#7FD6C2',

  /** Edge of a card. */
  line: '#D3DBD6',
  /** Between the rows of a card. */
  lineRow: '#DDE5DF',
  /** Edge of an input. */
  lineField: '#C5CFC8',
  /** Edge of a chip or a quiet button. */
  lineChip: '#B9C4BC',
  /** Row rules and edge of the entries table. */
  ledgerBlue: '#C9D8E4',
  /** Column rule of the entries table. */
  ledgerRed: '#EBC9BC',

  chipDueBg: '#FBE3B5',
  chipDueText: '#6B3A00',
  chipLateBg: '#F6D9CB',
  chipLateText: '#7A2A00',

  spine: '#131A40',
  spineEdge: '#2C3772',
  stitch: '#4A5594',
  track: '#E1E8E2',
  trackDark: '#3A4585',
  switchOff: '#7B859C',
};

/**
 * Loaded font family names. Each weight is its own family, so set `fontFamily`
 * only: adding `fontWeight` makes Android fall back or fake the weight.
 */
export const fonts = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
  bold: 'AnekLatin_700Bold',
  extrabold: 'AnekLatin_800ExtraBold',
  /** The narrow bold width, for amounts. */
  amount: 'AnekLatinSemiCondensed_700Bold',
};

/** Distances on a 4 px grid. */
export const space = (n: number): number => n * 4;

/**
 * Loads the app's text and icon fonts. True when the app can be shown: also
 * after a failed load, because the system font is better than a stuck start.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fonts.regular]: AnekLatin_400Regular,
    [fonts.medium]: AnekLatin_500Medium,
    [fonts.semibold]: AnekLatin_600SemiBold,
    [fonts.bold]: AnekLatin_700Bold,
    [fonts.extrabold]: AnekLatin_800ExtraBold,
    [fonts.amount]: require('./fonts/AnekLatinSemiCondensed_700Bold.ttf'),
    ...Feather.font,
    ...MaterialCommunityIcons.font,
  });
  return loaded || error !== null;
}
