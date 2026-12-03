import { randomUUID } from 'node:crypto';

export function createSampleTransactions(now = new Date()) {
  const examples = [];
  const add = (date, description, type, category, amountCents) => {
    examples.push({ id: randomUUID(), date, description, type, category, amountCents, sample: true });
  };

  const history = [
    [365000, 108000, 49000, 42000, 18000],
    [413000, 108000, 58000, 76000, 30000],
    [387000, 108000, 67000, 39000, 47000],
    [495000, 108000, 72000, 98000, 57000],
    [471000, 108000, 65000, 53000, 81000],
  ];

  for (const [index, amounts] of history.entries()) {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const month = localDate(date).slice(0, 7);
    add(`${month}-01`, 'Monthly payroll', 'income', 'Salary', amounts[0]);
    add(`${month}-02`, 'Apartment rent', 'expense', 'Housing', amounts[1]);
    add(`${month}-08`, 'Groceries and dining', 'expense', 'Food & dining', amounts[2]);
    add(`${month}-10`, 'Household purchases', 'expense', 'Shopping', amounts[3]);
    add(`${month}-13`, 'Travel and transit', 'expense', 'Transport', amounts[4]);
  }

  const recent = [
    [0, 'Whole Foods Market', 'expense', 'Food & dining', 8642],
    [2, 'Monthly payroll', 'income', 'Salary', 475000],
    [3, 'Spotify Premium', 'expense', 'Entertainment', 1199],
    [4, 'Uber ride', 'expense', 'Transport', 2475],
    [5, 'Juniper Coffee', 'expense', 'Food & dining', 1850],
    [7, 'Apartment rent', 'expense', 'Housing', 145000],
    [10, 'Freelance project', 'income', 'Freelance', 72000],
    [13, 'Home office supplies', 'expense', 'Shopping', 42650],
    [16, 'Internet and electricity', 'expense', 'Bills & utilities', 15800],
    [19, 'Weekly groceries', 'expense', 'Food & dining', 34000],
    [22, 'Transit pass', 'expense', 'Transport', 12000],
    [26, 'Museum membership', 'expense', 'Entertainment', 6400],
  ];

  for (const [daysAgo, ...details] of recent) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    add(localDate(date), ...details);
  }

  return examples;
}

function localDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
