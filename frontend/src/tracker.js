const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compactCurrency = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
});
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short' });

export const money = (cents) => currency.format(cents / 100);
export const compactMoney = (cents) => compactCurrency.format(cents / 100);
export const displayDate = (value) => dateLabel.format(new Date(`${value}T12:00:00`));

export function parseAmountToCents(amount) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount ?? '').trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function dayKey(date, offset = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
  const month = String(day.getMonth() + 1).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${String(day.getDate()).padStart(2, '0')}`;
}

export function totalByType(transactions) {
  const totals = { income: 0, expense: 0 };
  for (const transaction of transactions) totals[transaction.type] += transaction.amountCents;
  return totals;
}

export function totalsForPeriod(transactions, today, days) {
  const end = dayKey(today);
  const start = dayKey(today, 1 - days);
  const priorStart = dayKey(today, 1 - days * 2);
  const current = transactions.filter(({ date }) => date >= start && date <= end);
  const prior = transactions.filter(({ date }) => date >= priorStart && date < start);
  return { current, totals: totalByType(current), priorTotals: totalByType(prior) };
}

export function monthlyCashFlow(transactions, today, months) {
  const end = dayKey(today);
  return Array.from({ length: months }, (_, index) => {
    const first = new Date(today.getFullYear(), today.getMonth() - months + index + 1, 1);
    const key = dayKey(first).slice(0, 7);
    const period = transactions.filter(({ date }) => date.startsWith(key) && date <= end);
    return { key, label: monthLabel.format(first), ...totalByType(period) };
  });
}

export function spendingByCategory(transactions) {
  const totals = new Map();
  for (const { type, category, amountCents } of transactions) {
    if (type === 'expense') totals.set(category, (totals.get(category) ?? 0) + amountCents);
  }
  return Array.from(totals, ([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export async function request(path, options = {}) {
  const { body, ...init } = options;
  const response = await fetch(`/api${path}`, {
    ...init,
    ...(body && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (response.status === 204) return;

  const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
  if (!response.ok || !data) throw new Error(data?.message || 'Could not reach the tracker. Please try again.');
  return data;
}
