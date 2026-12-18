import { paymentRefusal } from '@/domain/refusal';
import { DESIGN_TODAY, RAVI_ID, designData } from '@/testing/designData';

// Ravi: given 30,000 on 1 Nov and 20,000 on 22 Nov; paid 5,000 on 15 Nov and on
// 1, 10 and 14 Dec. The balance is 30,000.
const ravi = designData.entries.filter((e) => e.personId === RAVI_ID);

const DATE_REFUSAL = {
  field: 'date',
  message: 'On this date the balance was less than this payment. Check the date.',
};

describe('paymentRefusal', () => {
  it('names the balance when a new payment is too big', () => {
    expect(paymentRefusal(ravi, { amount: 30001, date: DESIGN_TODAY })).toEqual({
      field: 'amount',
      message: 'Payment is more than the balance. Balance is ₹30,000.',
    });
  });

  it('adds the old amount back when a payment is edited', () => {
    expect(paymentRefusal(ravi, { id: 'r6', amount: 35001, date: '2026-12-14' })).toEqual({
      field: 'amount',
      message: 'Payment is more than the balance. The most you can enter is ₹35,000.',
    });
  });

  it.each([
    ['before any money was given', { amount: 1000, date: '2026-10-31' }],
    ['while only 25,000 was left', { amount: 28000, date: '2026-11-16' }],
    ['when an old payment is moved back', { id: 'r6', amount: 5000, date: '2026-10-31' }],
  ])('blames the date when the amount fits the balance today: %s', (_when, payment) => {
    expect(paymentRefusal(ravi, payment)).toEqual(DATE_REFUSAL);
  });

  it('names the largest amount for the date when that is less than today', () => {
    // 35,000 would fit today, but only 30,000 had been given by 15 Nov.
    expect(paymentRefusal(ravi, { id: 'r2', amount: 36000, date: '2026-11-15' })).toEqual({
      field: 'amount',
      message: 'Payment is more than the balance on this date. The most you can enter is ₹30,000.',
    });
  });

  it('never names zero as the largest amount', () => {
    expect(paymentRefusal(ravi, { amount: 40000, date: '2026-10-31' })).toEqual(DATE_REFUSAL);
    const joseph = designData.entries.filter((e) => e.personId === 'p-joseph');
    expect(paymentRefusal(joseph, { amount: 100, date: DESIGN_TODAY })).toEqual({
      field: 'amount',
      message: 'The balance is ₹0. There is nothing to collect.',
    });
  });

  it('counts an entry of the same date that was made later', () => {
    // Moved to the day of the second loan, r2 still sorts before it.
    const entries = ravi
      .filter((e) => ['r1', 'r2', 'r3'].includes(e.id))
      .map((e) => (e.id === 'r1' ? { ...e, amount: 5000 } : e));
    expect(paymentRefusal(entries, { id: 'r2', amount: 6000, date: '2026-11-22' })).toEqual(
      DATE_REFUSAL,
    );
  });
});
