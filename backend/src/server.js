import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createExpensesRouter } from './expenses.js';
import { createSampleTransactions } from './sample-data.js';

const categories = {
  income: ['Salary', 'Freelance', 'Investments', 'Other income'],
  expense: ['Housing', 'Food & dining', 'Shopping', 'Transport', 'Bills & utilities', 'Entertainment', 'Health', 'Other expense'],
};

const defaultDataFile = fileURLToPath(new URL('../data/transactions.json', import.meta.url));
const dataFile = resolve(process.env.TRACKER_DATA_FILE || defaultDataFile);
const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
const port = Number(process.env.PORT || 3001);

function writeTransactions(transactions) {
  mkdirSync(dirname(dataFile), { recursive: true });
  const temporaryFile = `${dataFile}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryFile, `${JSON.stringify(transactions, null, 2)}\n`, 'utf8');
    renameSync(temporaryFile, dataFile);
  } finally {
    rmSync(temporaryFile, { force: true });
  }
}

function readTransactions() {
  try {
    return JSON.parse(readFileSync(dataFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const sample = createSampleTransactions();
    writeTransactions(sample);
    return sample;
  }
}

function validateTransaction(input) {
  const { description, type, category, date, amountCents } = input ?? {};
  if (type !== 'income' && type !== 'expense') return 'Choose income or expense.';
  if (typeof description !== 'string' || !description.trim() || description.trim().length > 100) {
    return 'Enter a description between 1 and 100 characters.';
  }
  if (!categories[type].includes(category)) return 'Choose a category for this transaction type.';
  if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 100_000_000_00) {
    return 'Enter an amount between $0.01 and $100,000,000.00.';
  }
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Enter a valid date.';
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return 'Enter a valid date.';
  }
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
  response.json({ categories, transactions });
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

app.use('/api/expenses', createExpensesRouter({ readTransactions, writeTransactions }));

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
