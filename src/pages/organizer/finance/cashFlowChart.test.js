import test from 'node:test';
import assert from 'node:assert/strict';
import { cashFlowChart } from './cashFlowChart.js';
import { serviceExpenses } from './serviceExpenses.js';

const booking = {
  id: 'b1', eventId: 'e1', settlementOutcome: 'SETTLED', depositAmount: 9000,
  depositPaidAt: '2025-12-31T10:00:00', settledAt: '2026-01-01T10:00:00',
  amountFromTickets: 21000, shortfallAmount: 5000,
};
const data = {
  year: 2026,
  revenue: [
    { groupKey: '2026-01-01 00:00:00+07', groupLabel: 'Event A', revenue: '50000' },
    { groupKey: '2025-12-01 00:00:00+07', revenue: 7000 },
  ],
  expenses: serviceExpenses([booking, { ...booking, id: 'b2', depositRefundedAt: booking.settledAt }]).rows,
  withdrawals: ['PENDING', 'PROCESSING', 'REJECTED', 'COMPLETED'].map(status => ({
    status, amount: 12000, requestedAt: booking.depositPaidAt, paidAt: booking.settledAt,
  })),
};

test('Twelve months separate ticket revenue, settled spending and completed payouts', () => {
  const chart = cashFlowChart({ ...data, range: 'yearly' });
  assert.equal(chart.length, 12);
  assert.deepEqual(chart[0], { name: 'T1', revenue: 50000, expenses: 21000, withdrawals: 12000 });
  assert.deepEqual(cashFlowChart({ ...data, range: 'yearly', year: 2025 })[11],
    { name: 'T12', revenue: 7000, expenses: 9000, withdrawals: 0 });
});

test('Last 30 days span the year boundary and count a shortfall on its payment date', () => {
  const spending = serviceExpenses([{ ...booking, shortfallPaidAt: '2026-01-02T14:00:00' }]);
  const revenue = [
    { groupKey: '2025-12-31 00:00:00+07', revenue: '18000' },
    { groupKey: '2026-01-01 00:00:00+07', revenue: 25000 },
    { groupKey: '2025-12-03 00:00:00+07', revenue: 99999 },
  ];
  const chart = cashFlowChart({ ...data, revenue, range: 'monthly', today: new Date(2026, 0, 2), expenses: spending.rows });
  assert.equal(chart.length, 30);
  assert.deepEqual(chart.slice(-3).map(point => point.revenue), [18000, 25000, 0]);
  assert.equal(chart.reduce((sum, point) => sum + point.revenue, 0), 43000);
  assert.equal(chart.at(-3).expenses, 9000);
  assert.equal(chart.at(-2).withdrawals, 12000);
  assert.equal(chart.at(-1).expenses, 5000);
  assert.equal(chart.reduce((sum, point) => sum + point.expenses, 0), spending.totals.get('e1'));
});

test('Transaction history never substitutes for dashboard revenue', () => {
  const transactions = [{ sourceType: 'TICKET_SALE', paymentStatus: 'SUCCESS', timestamp: Date.parse(booking.settledAt), amount: 90000 }];
  const chart = cashFlowChart({ ...data, transactions, revenue: [], range: 'yearly' });
  assert.deepEqual(chart[0], { name: 'T1', revenue: 0, expenses: 21000, withdrawals: 12000 });
});
