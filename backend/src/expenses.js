import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { legacyCategoryNames } from './categories.js';
import { isCalendarDate, isValidAmount } from './validation.js';

function validateExpense(input, categories) {
  const { description, category, date, amountCents } = input ?? {};
  const trimmedDescription = typeof description === 'string' ? description.trim() : '';

  if (trimmedDescription.length > 100) {
    return 'Enter a description of 100 characters or fewer.';
  }

  const categoryName = typeof category === 'string' && Object.hasOwn(legacyCategoryNames, category)
    ? legacyCategoryNames[category]
    : category;
  if (!categories.includes(categoryName)) return 'Choose a category for this expense.';

  if (!isValidAmount(amountCents)) {
    return 'Enter a positive amount with up to two decimal places.';
  }
  if (!isCalendarDate(date)) return 'Enter a valid date.';

  return {
    type: 'expense',
    category: categoryName,
    description: trimmedDescription || categoryName,
    date,
    amountCents,
  };
}

export function createExpensesRouter({ readTransactions, writeTransactions, readCategoryNames }) {
  const router = Router();

  router.get('/', (_request, response) => {
    const expenses = readTransactions()
      .filter(({ type }) => type === 'expense')
      .sort((a, b) => b.date.localeCompare(a.date));
    response.json({ categories: readCategoryNames().expense, expenses });
  });

  router.post('/', (request, response) => {
    const fields = validateExpense(request.body, readCategoryNames().expense);
    if (typeof fields === 'string') return response.status(400).json({ message: fields });

    const expense = { id: randomUUID(), ...fields };
    writeTransactions([...readTransactions(), expense]);
    response.status(201).json(expense);
  });

  router.put('/:id', (request, response) => {
    const fields = validateExpense(request.body, readCategoryNames().expense);
    if (typeof fields === 'string') return response.status(400).json({ message: fields });

    const transactions = readTransactions();
    const index = transactions.findIndex(({ id, type }) => id === request.params.id && type === 'expense');
    if (index === -1) return response.status(404).json({ message: 'This expense could not be found.' });

    const expense = { id: request.params.id, ...fields };
    transactions[index] = expense;
    writeTransactions(transactions);
    response.json(expense);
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
