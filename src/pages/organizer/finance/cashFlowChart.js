export function cashFlowChart({ year, range, revenue, expenses, withdrawals, today = new Date() }) {
  const monthly = range === 'yearly';
  const pad = value => String(value).padStart(2, '0');
  const dateKey = date => {
    const month = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
    return monthly ? month : `${month}-${pad(date.getDate())}`;
  };
  const buckets = Array.from({ length: monthly ? 12 : 30 }, (_, index) => {
    const d = monthly
      ? new Date(year, index, 1)
      : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29 + index);
    const name = monthly ? `T${index + 1}` : `${d.getDate()}/${d.getMonth() + 1}`;
    return [dateKey(d), { name, revenue: 0, expenses: 0, withdrawals: 0 }];
  });
  const byDate = new Map(buckets);
  const add = (field, timestamp, amount) => {
    if (timestamp == null) return;
    const bucket = byDate.get(dateKey(new Date(timestamp)));
    if (bucket && Number.isFinite(Number(amount))) bucket[field] += Math.abs(Number(amount));
  };

  // Keep the calendar period assigned by the database, even across time zones.
  for (const row of revenue) {
    const key = String(row.groupKey ?? row.bucket ?? row.groupLabel).slice(0, monthly ? 7 : 10);
    const bucket = byDate.get(key);
    const amount = Number(row.revenue);
    if (bucket && Number.isFinite(amount)) bucket.revenue += amount;
  }
  for (const row of expenses) add('expenses', row.timestamp, row.amount);
  for (const row of withdrawals) {
    if (row.status === 'COMPLETED') add('withdrawals', row.paidAt || row.processedAt, row.amount);
  }
  return [...byDate.values()];
}
