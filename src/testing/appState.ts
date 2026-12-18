import { act } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

type Listener = (state: AppStateStatus) => void;

const listeners = new Set<Listener>();

/**
 * Lets the tests of a file send the app to the background and back with
 * `moveApp`. Call it once at the top of the file.
 */
export function fakeAppState(): void {
  beforeEach(() => {
    listeners.clear();
    setCurrentState('active');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      const listener = handler as Listener;
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) } as never;
    });
  });
}

function setCurrentState(state: AppStateStatus): void {
  (AppState as { currentState: AppStateStatus }).currentState = state;
}

export async function moveApp(state: AppStateStatus): Promise<void> {
  // React Native's own listener comes first, so the state is known to the others.
  setCurrentState(state);
  // A copy, as React Native does: a listener added now hears only the next change.
  await act(async () => [...listeners].forEach((listener) => listener(state)));
}
