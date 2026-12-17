import { renderHook } from '@testing-library/react-native';
import * as Font from 'expo-font';

import { colors, fonts, space, useAppFonts } from '@/ui/theme';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: jest.fn(),
}));

const useFonts = jest.mocked(Font.useFonts);

describe('theme', () => {
  it('has the agreed colours', () => {
    expect(colors).toMatchObject({
      ground: '#EEF3EC',
      paper: '#FCFDFB',
      ink: '#1A2250',
      text2: '#4A5273',
      muted: '#5E6787',
      toPay: '#B3440B',
      paid: '#0A6B5C',
      teal: '#7FD6C2',
      line: '#D3DBD6',
      chipDueBg: '#FBE3B5',
      chipDueText: '#6B3A00',
      chipLateBg: '#F6D9CB',
      chipLateText: '#7A2A00',
      spine: '#131A40',
      stitch: '#4A5594',
      trackDark: '#3A4585',
    });
  });

  it('spaces on a 4 px grid', () => {
    expect([space(0), space(1), space(5)]).toEqual([0, 4, 20]);
  });
});

describe('useAppFonts', () => {
  it('loads every font family the theme names', async () => {
    useFonts.mockReturnValue([true, null]);
    const { result } = await renderHook(() => useAppFonts());
    expect(result.current).toBe(true);
    expect(Object.keys(useFonts.mock.calls[0][0])).toEqual(
      expect.arrayContaining(Object.values(fonts)),
    );
  });

  it('is not ready while the fonts load', async () => {
    useFonts.mockReturnValue([false, null]);
    const { result } = await renderHook(() => useAppFonts());
    expect(result.current).toBe(false);
  });

  it('opens the app with the system font when loading fails', async () => {
    useFonts.mockReturnValue([false, new Error('no font')]);
    const { result } = await renderHook(() => useAppFonts());
    expect(result.current).toBe(true);
  });
});
