import type { Mode } from '@/domain/types';

export const MODES: Mode[] = ['cash', 'upi', 'bank'];

export const MODE_NAMES: Record<Mode, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };
