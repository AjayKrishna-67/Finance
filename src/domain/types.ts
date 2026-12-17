export type EntryType = 'given' | 'paid';
export type Mode = 'cash' | 'upi' | 'bank';

export interface Person {
  id: string;
  name: string;
  phone: string;
  note: string;
  /** Local calendar date, `YYYY-MM-DD`, or null when no due date is set. */
  nextDueDate: string | null;
  reminderOn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Entry {
  id: string;
  personId: string;
  type: EntryType;
  /** Whole rupees, greater than 0. */
  amount: number;
  /** Local calendar date, `YYYY-MM-DD`. */
  date: string;
  mode: Mode;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonSummary extends Person {
  given: number;
  paid: number;
  /** Never stored: sum of `given` minus sum of `paid`. */
  balance: number;
  entryCount: number;
  lastPaidDate: string | null;
}

export interface AllData {
  people: Person[];
  entries: Entry[];
}
