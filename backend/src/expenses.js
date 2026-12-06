import { randomUUID } from 'node:crypto';
import { Router } from 'express';

export const expenseCategories = [
  'Food & Drinks',
  'Transportation',
  'Shopping',
  'Bills & Utilities',
  'Entertainment',
];

const categoryToStored = {
  'Food & Drinks': 'Food & dining',
  Transportation: 'Transport',
  Shopping: 'Shopping',
  'Bills & Utilities': 'Bills & utilities',
  Entertainment: 'Entertainment',
};

const storedToCategory = Object.fromEntries(
  Object.entries(categoryToStored).map(([label, stored]) => [stored, label]),
);

function validateExpense(input) {
  const { description, category, date, amountCents } = input ?? {};
  const trimmedDescription = typeof description === 'string' ? description.trim() : '';

  if (trimmedDescription.length > 100) {
    return 'Enter a description of 100 characters or fewer.';
  }

  const acCategory = expenseCategories.includes(category)
    ? category
    : storedToCategory[category];
  if (!acCategory) return 'Choose a category for this expense.';

  if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 100_000_000_00) {
    return 'Enter a positive amount with up to two decimal places.';
  }
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Enter a valid date.';
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return 'Enter a valid date.';
  }

  return {
    type: 'expense',
    category: categoryToStored[acCategory],
    description: trimmedDescription || acCategory,
    date,
    amountCents,
  };
}

function toExpenseResponse(transaction) {
  return {
    ...transaction,
    category: storedToCategory[transaction.category] ?? transaction.category,
  };
}

export function createExpensesRouter({ readTransactions, writeTransactions }) {
  const router = Router();

  router.get('/', (_request, response) => {
    const expenses = readTransactions()
      .filter(({ type }) => type === 'expense')
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(toExpenseResponse);
    response.json({ categories: expenseCategories, expenses });
  });

  router.post('/', (request, response) => {
    const fields = validateExpense(request.body);
    if (typeof fields === 'string') return response.status(400).json({ message: fields });

    const expense = { id: randomUUID(), ...fields };
    writeTransactions([...readTransactions(), expense]);
    response.status(201).json(toExpenseResponse(expense));
  });

  router.put('/:id', (request, response) => {
    const fields = validateExpense(request.body);
    if (typeof fields === 'string') return response.status(400).json({ message: fields });

    const transactions = readTransactions();
    const index = transactions.findIndex(({ id, type }) => id === request.params.id && type === 'expense');
    if (index === -1) return response.status(404).json({ message: 'This expense could not be found.' });

    const expense = { id: request.params.id, ...fields };
    transactions[index] = expense;
    writeTransactions(transactions);
    response.json(toExpenseResponse(expense));
  });

  router.delete('/:id', (request, response) => {
    const transactions = readTransactions();
    const target = transactions.find(({ id, type }) => id === request.params.id && type === 'expense');
    if (!target) return response.status(404).json({ message: 'This expense could not be found.' });

    writeTransactions(transactions.filter(({ id }) => id !== request.params.id));
    response.sendStatus(204);
  });

  return router;
}
