import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createCategoriesRouter, createCategoryStore, migrateLegacyCategories } from './categories.js';
import { createExpensesRouter } from './expenses.js';
import { createJsonStore } from './json-store.js';
import { createSampleTransactions } from './sample-data.js';
import { createSavingsGoalsRouter } from './savings-goals.js';
import { isCalendarDate, isValidAmount } from './validation.js';

const defaultDataFile = fileURLToPath(new URL('../data/transactions.json', import.meta.url));
const dataFile = resolve(process.env.TRACKER_DATA_FILE || defaultDataFile);
const goalsFile = process.env.TRACKER_DATA_FILE ? `${dataFile}.savings-goals.json` : join(dirname(dataFile), 'savings-goals.json');
const categoriesFile = process.env.TRACKER_DATA_FILE ? `${dataFile}.categories.json` : join(dirname(dataFile), 'categories.json');
const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
const port = Number(process.env.PORT || 3001);
const transactionStore = createJsonStore(dataFile, createSampleTransactions);
const writeTransactions = transactionStore.write;
const savingsGoals = createJsonStore(goalsFile, () => []);
const categoryStore = createCategoryStore(categoriesFile, { readTransactions, writeTransactions });
const { readCategories, readCategoryNames } = categoryStore;

// Transactions saved with category names from before FT-11 are moved onto the matching default whenever they are read.
function readTransactions() {
  const { transactions, changed } = migrateLegacyCategories(transactionStore.read());
  if (changed) writeTransactions(transactions);
  return transactions;
}

// Load the default categories on first launch.
readCategories();

function validateTransaction(input) {
  const { description, type, category, date, amountCents } = input ?? {};
  if (type !== 'income' && type !== 'expense') return 'Choose income or expense.';
  if (typeof description !== 'string' || !description.trim() || description.trim().length > 100) {
    return 'Enter a description between 1 and 100 characters.';
  }
  if (!readCategoryNames()[type].includes(category)) return 'Choose a category for this transaction type.';
  if (!isValidAmount(amountCents)) {
    return 'Enter an amount between $0.01 and $100,000,000.00.';
  }
  if (!isCalendarDate(date)) return 'Enter a valid date.';
  return { description: description.trim(), type, category, date, amountCents };
}

const app = express();
app.disable('x-powered-by');
app.use('/api', express.json({ limit: '16kb' }));
app.use('/api', (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));

app.get('/api/transactions', (_request, response) => {
  const transactions = readTransactions().reverse().sort((a, b) => b.date.localeCompare(a.date));
  response.json({ categories: readCategoryNames(), transactions });
});

app.post('/api/transactions', (request, response) => {
  const fields = validateTransaction(request.body);
  if (typeof fields === 'string') return response.status(400).json({ message: fields });

  const transaction = { id: randomUUID(), ...fields };
  writeTransactions([...readTransactions(), transaction]);
  response.status(201).json(transaction);
});

app.put('/api/transactions/:id', (request, response) => {
  const fields = validateTransaction(request.body);
  if (typeof fields === 'string') return response.status(400).json({ message: fields });

  const transactions = readTransactions();
  const index = transactions.findIndex(({ id }) => id === request.params.id);
  if (index === -1) return response.status(404).json({ message: 'This transaction could not be found.' });

  const transaction = { id: request.params.id, ...fields };
  transactions[index] = transaction;
  writeTransactions(transactions);
  response.json(transaction);
});

app.delete('/api/transactions/:id', (request, response) => {
  const transactions = readTransactions();
  const remaining = transactions.filter(({ id }) => id !== request.params.id);
  if (remaining.length === transactions.length) {
    return response.status(404).json({ message: 'This transaction could not be found.' });
  }
  writeTransactions(remaining);
  response.sendStatus(204);
});

app.delete('/api/sample-transactions', (_request, response) => {
  writeTransactions(readTransactions().filter(({ sample }) => !sample));
  response.sendStatus(204);
});

app.use('/api/categories', createCategoriesRouter(categoryStore));
app.use('/api/expenses', createExpensesRouter({ readTransactions, writeTransactions, readCategoryNames }));
app.use('/api/savings-goals', createSavingsGoalsRouter(savingsGoals));

app.use('/api', (_request, response) => response.status(404).json({ message: 'API route not found.' }));
app.use(express.static(frontend));
app.get('/', (_request, response) => {
  response.status(404).send(`The frontend has not been built. Run npm run build, or open the Vite development server.`);
});

app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') return response.status(400).json({ message: 'Send valid JSON.' });
  if (error.type === 'entity.too.large') return response.status(413).json({ message: 'This request is too large.' });
  console.error(error);
  response.status(500).json({ message: 'The tracker could not save or load your data. Try again.' });
});

app.listen(port, '127.0.0.1', () => console.log(`Financial tracker API running at http://127.0.0.1:${port}`));
