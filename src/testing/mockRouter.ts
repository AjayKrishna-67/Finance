// Stands in for expo-router in tests of one screen. At the top of the test file:
//
//   jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
//   beforeEach(() => jest.clearAllMocks());
//
// Then `import { router } from 'expo-router'` gives this router, for
// `expect(router.push).toHaveBeenCalledWith(...)`.
import { useEffect } from 'react';

export const router = {
  push: jest.fn(),
  navigate: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismiss: jest.fn(),
  dismissTo: jest.fn(),
  dismissAll: jest.fn(),
  canGoBack: jest.fn(() => true),
};

export const useRouter = () => router;

export const useLocalSearchParams = jest.fn((): Record<string, string> => ({}));

/** A screen rendered on its own always has the focus. */
export function useFocusEffect(effect: () => void | (() => void)): void {
  useEffect(effect, [effect]);
}
