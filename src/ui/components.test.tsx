import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Chip from '@/ui/Chip';
import Field from '@/ui/Field';
import LogoMark from '@/ui/LogoMark';
import ProgressBar from '@/ui/ProgressBar';
import Screen from '@/ui/Screen';
import StatusBadge from '@/ui/StatusBadge';
import SwitchRow from '@/ui/SwitchRow';
import { colors } from '@/ui/theme';
import Toggle from '@/ui/Toggle';

describe('AmountText', () => {
  it('shows rupees with Indian grouping', async () => {
    await render(<AmountText value={184500} testID="total" />);
    expect(screen.getByTestId('total')).toHaveTextContent('₹1,84,500');
  });

  it('leaves out the rupee sign when asked', async () => {
    await render(<AmountText value={30000} symbol={false} testID="cell" />);
    expect(screen.getByTestId('cell')).toHaveTextContent('30,000');
  });

  it('makes a very long amount smaller so it stays on one line', async () => {
    await render(
      <>
        <AmountText value={184500} size={46} testID="normal" />
        <AmountText value={9999999999} size={46} testID="long" />
      </>,
    );
    const size = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).fontSize;
    expect(size('normal')).toBe(46);
    expect(size('long')).toBeLessThan(46);
    expect(screen.getByTestId('long')).toHaveTextContent('₹9,99,99,99,999');
  });
});

describe('StatusBadge', () => {
  it.each([
    [{ kind: 'late', days: 5 } as const, '5 days late'],
    [{ kind: 'today' } as const, 'Due today'],
    [{ kind: 'upcoming', date: '2026-12-20' } as const, 'Due 20 Dec'],
    [{ kind: 'settled' } as const, 'Settled'],
  ])('shows %j as "%s"', async (status, label) => {
    await render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it('shows nothing without a due date', async () => {
    await render(<StatusBadge status={{ kind: 'none' }} />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('AppButton', () => {
  it.each(['primary', 'outline', 'text'] as const)('calls onPress (%s)', async (kind) => {
    const onPress = jest.fn();
    await render(<AppButton label="Save payment" kind={kind} onPress={onPress} testID="save" />);
    await fireEvent.press(screen.getByTestId('save'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Save payment' })).toBeEnabled();
  });

  it('does not call onPress when disabled', async () => {
    const onPress = jest.fn();
    await render(<AppButton label="Send file" onPress={onPress} disabled testID="send" />);
    await fireEvent.press(screen.getByTestId('send'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('send')).toBeDisabled();
  });

  it('renders with an icon', async () => {
    await render(<AppButton label="Add person" icon="plus" size="pill" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Add person' })).toBeOnTheScreen();
  });
});

describe('SwitchRow', () => {
  function Row() {
    const [on, setOn] = useState(false);
    return <SwitchRow label="Lock the app" hint="Fingerprint" value={on} onChange={setOn} testID="lock" />;
  }

  it('toggles', async () => {
    await render(<Row />);
    expect(screen.getByText('Fingerprint')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'Lock the app' })).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('lock'));
    expect(screen.getByTestId('lock')).toBeChecked();
    await fireEvent.press(screen.getByTestId('lock'));
    expect(screen.getByTestId('lock')).not.toBeChecked();
  });
});

describe('Toggle', () => {
  it('reports the new value', async () => {
    const onChange = jest.fn();
    await render(<Toggle label="Remind me" value onChange={onChange} testID="remind" />);
    expect(screen.getByTestId('remind')).toBeChecked();
    await fireEvent.press(screen.getByTestId('remind'));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('does nothing when disabled', async () => {
    const onChange = jest.fn();
    await render(<Toggle label="Remind me" value={false} onChange={onChange} disabled testID="remind" />);
    await fireEvent.press(screen.getByTestId('remind'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Chip', () => {
  it('is a button that tells whether it is selected', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Chip label="All 5" selected onPress={onPress} />
        <Chip label="Settled 1" onPress={onPress} testID="settled" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'All 5' })).toBeSelected();
    expect(screen.getByTestId('settled')).not.toBeSelected();
    await fireEvent.press(screen.getByTestId('settled'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is a plain note without onPress', async () => {
    await render(<Chip label="Not downloaded yet" testID="last" />);
    expect(screen.getByTestId('last')).toHaveTextContent('Not downloaded yet');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Field', () => {
  it('passes on typed text and shows the error', async () => {
    const onChangeText = jest.fn();
    await render(
      <Field
        label="Name"
        value=""
        onChangeText={onChangeText}
        error="Enter a name."
        errorTestID="name-error"
        testID="name"
      />,
    );
    expect(screen.getByText('Name')).toBeOnTheScreen();
    expect(screen.getByTestId('name-error')).toHaveTextContent('Enter a name.');
    await fireEvent.changeText(screen.getByTestId('name'), 'Ravi');
    expect(onChangeText).toHaveBeenCalledWith('Ravi');
  });

  it('stops text before it is too long for one Excel cell', async () => {
    await render(
      <>
        <Field label="Note" value="" onChangeText={jest.fn()} testID="note" />
        <Field label="Phone" value="" onChangeText={jest.fn()} maxLength={20} testID="phone" />
      </>,
    );
    expect(screen.getByTestId('note').props.maxLength).toBe(10000);
    expect(screen.getByTestId('phone').props.maxLength).toBe(20);
  });

  it('has a rupee sign and a number keyboard for amounts', async () => {
    await render(
      <Field variant="amount" label="Amount paid" value="5,000" onChangeText={jest.fn()} testID="amount" />,
    );
    expect(screen.getByText('₹')).toBeOnTheScreen();
    expect(screen.getByTestId('amount')).toHaveDisplayValue('5,000');
    expect(screen.getByTestId('amount').props.keyboardType).toBe('number-pad');
  });

  it('has no visible label for search, only a spoken one', async () => {
    await render(
      <Field
        variant="search"
        label="Search name or phone"
        placeholder="Search name or phone"
        value=""
        onChangeText={jest.fn()}
      />,
    );
    expect(screen.queryByText('Search name or phone')).toBeNull();
    expect(screen.getByLabelText('Search name or phone')).toBeOnTheScreen();
  });
});

describe('ProgressBar', () => {
  it.each([
    [0.59, 59],
    [0, 0],
    [1, 100],
    [0.999, 99],
    [1.4, 100],
    [-1, 0],
    [NaN, 0],
  ])('turns the fraction %d into %d percent', async (fraction, now) => {
    await render(<ProgressBar fraction={fraction} />);
    expect(screen.getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 100, now });
  });
});

describe('LogoMark', () => {
  it('shows VS in a square of the given size', async () => {
    await render(<LogoMark size={68} />);
    const mark = screen.getByRole('image', { name: 'VS logo' });
    expect(mark).toHaveTextContent('VS');
    expect(mark).toHaveStyle({ width: 68, height: 68, backgroundColor: colors.ink });
  });
});

describe('Screen', () => {
  it.each([false, true])('shows its children and footer (scroll %s)', async (scroll) => {
    await render(
      <Screen scroll={scroll} footer={<Text>Footer</Text>}>
        <Text>Body</Text>
      </Screen>,
    );
    expect(screen.getByText('Body')).toBeOnTheScreen();
    expect(screen.getByText('Footer')).toBeOnTheScreen();
  });
});
