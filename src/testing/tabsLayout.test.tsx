// Not beside the layout: expo-router takes every file in `app` as a route.
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import TabsLayout from '../../app/(tabs)/_layout';

const renderTabs = () =>
  renderRouter({
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': () => <Text>home screen</Text>,
    '(tabs)/entries': () => <Text>entries screen</Text>,
    '(tabs)/backup': () => <Text>backup screen</Text>,
    '(tabs)/settings': () => <Text>settings screen</Text>,
  });

const borderOf = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id).props.style).borderTopColor;

describe('tabs', () => {
  it('shows the four tabs, with People open', async () => {
    await renderTabs();
    expect(screen.getAllByRole('tab').map((tab) => tab.props.testID)).toEqual([
      'tab-people',
      'tab-entries',
      'tab-backup',
      'tab-settings',
    ]);
    expect(screen.getByTestId('tab-people')).toHaveTextContent(/People$/);
    expect(screen.getByTestId('tab-entries')).toHaveTextContent(/Entries$/);
    expect(screen.getByTestId('tab-backup')).toHaveTextContent(/Excel$/);
    expect(screen.getByTestId('tab-settings')).toHaveTextContent(/Settings$/);
    expect(screen.getByTestId('tab-people')).toBeSelected();
    expect(screen.getByText('home screen')).toBeOnTheScreen();
  });

  it.each([
    ['tab-entries', '/entries', 'entries screen'],
    ['tab-backup', '/backup', 'backup screen'],
    ['tab-settings', '/settings', 'settings screen'],
  ])('opens %s', async (testID, path, text) => {
    await renderTabs();
    await fireEvent.press(screen.getByTestId(testID));
    await act(async () => undefined);
    expect(screen).toHavePathname(path);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.getByTestId(testID)).toBeSelected();
    expect(screen.getByTestId('tab-people')).not.toBeSelected();
    expect(borderOf(testID)).not.toBe(borderOf('tab-people'));
  });
});
