import { router } from 'expo-router';

// Screens open with `navigate`, which does nothing when the same screen is open
// already. With `push` a double tap would open it twice.
export const openPerson = (id: string) =>
  router.navigate({ pathname: '/person/[id]', params: { id } });

/** Leaves a screen. A screen opened by a reminder may have nothing under it. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)');
}
