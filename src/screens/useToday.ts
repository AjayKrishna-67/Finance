import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayLocal } from '@/domain/dates';

/** Today's date. It moves on when the app is opened again on a later day. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayLocal());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(todayLocal());
    });
    return () => subscription.remove();
  }, []);
  return today;
}
