import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import {
  createCategoriesRouter,
  createCategoryStore,
  createDefaultCategories,
  defaultCategoryNames,
  groupCategoryNames,
  maxCategoryNameLength,
  migrateLegacyCategories,
  validateNewCategory,
} from '../src/categories.js';
import { createExpensesRouter } from '../src/expenses.js';
import { createSampleTransactions } from '../src/sample-data.js';

const expenseNames = ['Food & Drinks', 'Transportation', 'Shopping', 'Bills & Utilities', 'Entertainment'];
const incomeNames = ['Salary', 'Allowance', 'Freelance', 'Gifts', 'Others'];

function temporaryFile(name) {
  const directory = mkdtempSync(join(tmpdir(), 'folio-categories-'));
  after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, name);
}

async function startServer(router, path) {
  const app = express();
  app.use(express.json());
  app.use(path, router);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  return { baseUrl: `http://127.0.0.1:${server.address().port}${path}`, close: () => server.close() };
}

describe('default category list (FT-12, FT-26)', () => {
  test('defines the expense and income defaults', () => {
    assert.deepEqual(defaultCategoryNames.expense, expenseNames);
    assert.deepEqual(defaultCategoryNames.income, incomeNames);
  });

  test('cannot be changed at runtime', () => {
    assert.ok(Object.isFrozen(defaultCategoryNames));
    assert.ok(Object.isFrozen(defaultCategoryNames.expense));
    assert.throws(() => defaultCategoryNames.expense.push('Travel'), TypeError);
  });

  test('creates ten default categories with stable ids and types', () => {
    const categories = createDefaultCategories();
    assert.equal(categories.length, 10);
    assert.ok(categories.every(({ isDefault }) => isDefault === true));
    assert.equal(new Set(categories.map(({ id }) => id)).size, 10);
    assert.deepEqual(categories.find(({ name }) => name === 'Food & Drinks'), {
      id: 'expense-food-and-drinks', name: 'Food & Drinks', type: 'expense', isDefault: true,
    });
  });

  test('groups category names by record type', () => {
    assert.deepEqual(groupCategoryNames(createDefaultCategories()), { expense: expenseNames, income: incomeNames });
  });
});

describe('category store (FT-13)', () => {
  test('creates the defaults on first launch', () => {
    const file = temporaryFile('categories.json');
    assert.equal(existsSync(file), false);

    const { readCategories, readCategoryNames } = createCategoryStore(file);
    assert.deepEqual(readCategories(), createDefaultCategories());
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), createDefaultCategories());
    assert.deepEqual(readCategoryNames(), { expense: expenseNames, income: incomeNames });
  });

  test('restores missing or edited defaults and keeps custom categories', () => {
    const file = temporaryFile('categories.json');
    const custom = { id: 'expense-pets', name: 'Pets', type: 'expense', isDefault: false };
    const stored = createDefaultCategories()
      .filter(({ name }) => name !== 'Shopping' && name !== 'Gifts')
      .map((category) => (category.name === 'Salary' ? { ...category, name: 'Wages' } : category));
    writeFileSync(file, JSON.stringify([...stored, custom]));

    const categories = createCategoryStore(file).readCategories();
    assert.deepEqual(categories, [...createDefaultCategories(), custom]);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), categories);
  });
});

describe('legacy category migration', () => {
  test('moves old category names onto the defaults', () => {
    const transactions = [
      { id: '1', type: 'expense', category: 'Food & dining' },
      { id: '2', type: 'expense', category: 'Transport' },
      { id: '3', type: 'expense', category: 'Housing' },
      { id: '4', type: 'expense', category: 'Bills & utilities' },
      { id: '5', type: 'income', category: 'Investments' },
      { id: '6', type: 'income', category: 'Other income' },
      { id: '7', type: 'income', category: 'Salary' },
    ];
    const { transactions: migrated, changed } = migrateLegacyCategories(transactions);
    assert.equal(changed, true);
    assert.deepEqual(migrated.map(({ category }) => category), [
      'Food & Drinks', 'Transportation', 'Bills & Utilities', 'Bills & Utilities', 'Others', 'Others', 'Salary',
    ]);
    assert.equal(transactions[0].category, 'Food & dining', 'the input is not mutated');
  });

  test('reports no change when every category is current', () => {
    const transactions = [{ id: '1', type: 'expense', category: 'Shopping' }];
    assert.deepEqual(migrateLegacyCategories(transactions), { transactions, changed: false });
  });

  test('sample data maps onto default categories of the matching type', () => {
    for (const { type, category } of migrateLegacyCategories(createSampleTransactions()).transactions) {
      assert.ok(defaultCategoryNames[type].includes(category), `${category} is a ${type} category`);
    }
  });
});

describe('categories API (FT-14)', () => {
  let server;

  before(async () => {
    const { readCategories } = createCategoryStore(temporaryFile('categories.json'));
    server = await startServer(createCategoriesRouter({ readCategories }), '/api/categories');
  });
  after(() => server.close());

  test('GET lists the ten default categories', async () => {
    const response = await fetch(server.baseUrl);
    assert.equal(response.status, 200);
    const { categories } = await response.json();
    assert.equal(categories.length, 10);
    assert.ok(categories.every(({ isDefault }) => isDefault));
  });

  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    test(`${method} on a default category is rejected with 403`, async () => {
      const response = await fetch(`${server.baseUrl}/expense-shopping`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'DELETE' ? undefined : JSON.stringify({ name: 'Groceries' }),
      });
      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { message: 'Default categories cannot be renamed or deleted.' });
    });
  }

  test('the default category is unchanged after rename and delete attempts', async () => {
    const response = await fetch(`${server.baseUrl}/expense-shopping`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).name, 'Shopping');
  });

  test('an unknown category returns 404', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const response = await fetch(`${server.baseUrl}/expense-unknown`, { method });
      assert.equal(response.status, 404, method);
    }
  });
});

test('expense writes store the category name shared by Expenses and Transactions', async (t) => {
  let storedTransactions = [];
  const router = createExpensesRouter({
    readTransactions: () => storedTransactions,
    writeTransactions: (transactions) => { storedTransactions = transactions; },
    readCategoryNames: () => groupCategoryNames(createDefaultCategories()),
  });
  const server = await startServer(router, '/api/expenses');
  t.after(() => server.close());

  const fields = { description: 'Groceries', amountCents: 1500, date: '2026-12-14' };
  const headers = { 'Content-Type': 'application/json' };
  const created = await fetch(server.baseUrl, {
    method: 'POST', headers, body: JSON.stringify({ ...fields, category: 'Food & Drinks' }),
  });
  assert.equal(created.status, 201);
  const expense = await created.json();
  assert.deepEqual(storedTransactions, [expense]);
  assert.equal(expense.category, 'Food & Drinks');

  const updated = await fetch(`${server.baseUrl}/${expense.id}`, {
    method: 'PUT', headers, body: JSON.stringify({ ...fields, category: 'Transport' }),
  });
  assert.equal(updated.status, 200);
  assert.equal(storedTransactions[0].category, 'Transportation');
  assert.deepEqual(await updated.json(), storedTransactions[0]);

  const rejected = await fetch(server.baseUrl, {
    method: 'POST', headers, body: JSON.stringify({ ...fields, category: 'Salary' }),
  });
  assert.equal(rejected.status, 400);
  assert.equal(storedTransactions.length, 1);
});

describe('custom category validation (FT-18)', () => {
  const categories = createDefaultCategories();

  test('requires an expense or income type', () => {
    for (const type of [undefined, '', 'savings']) {
      assert.equal(validateNewCategory({ name: 'Pets', type }, categories), 'Choose whether this category is for expenses or income.');
    }
  });

  test('requires a name after trimming spaces', () => {
    for (const name of [undefined, '', '    ', 42]) {
      assert.equal(validateNewCategory({ name, type: 'expense' }, categories), 'Enter a category name.');
    }
  });

  test('allows at most 30 characters after trimming spaces', () => {
    const longest = 'a'.repeat(maxCategoryNameLength);
    assert.deepEqual(validateNewCategory({ name: `  ${longest}  `, type: 'expense' }, categories), { name: longest, type: 'expense' });
    assert.equal(
      validateNewCategory({ name: `${longest}b`, type: 'expense' }, categories),
      'Category names can be at most 30 characters.',
    );
  });

  test('rejects a name already used by the same type, ignoring case', () => {
    assert.equal(
      validateNewCategory({ name: ' sHoPpInG ', type: 'expense' }, categories),
      'There is already an expense category called “Shopping”.',
    );
    assert.equal(
      validateNewCategory({ name: 'salary', type: 'income' }, categories),
      'There is already an income category called “Salary”.',
    );
  });

  test('allows the same name for the other type', () => {
    assert.deepEqual(validateNewCategory({ name: 'Shopping', type: 'income' }, categories), { name: 'Shopping', type: 'income' });
  });
});

describe('add custom category (FT-19, FT-20)', () => {
  test('saves a valid category after the defaults and keeps it on reload', () => {
    const file = temporaryFile('categories.json');
    const { category } = createCategoryStore(file).addCategory({ name: '  Pets  ', type: 'expense' });
    assert.deepEqual(category, { id: 'expense-pets', name: 'Pets', type: 'expense', isDefault: false });

    const reloaded = createCategoryStore(file);
    assert.deepEqual(reloaded.readCategories(), [...createDefaultCategories(), category]);
    assert.deepEqual(reloaded.readCategoryNames().expense, [...expenseNames, 'Pets']);
  });

  test('saves nothing for an invalid name', () => {
    const file = temporaryFile('categories.json');
    const store = createCategoryStore(file);
    assert.deepEqual(store.addCategory({ name: 'FOOD & DRINKS', type: 'expense' }), {
      error: 'There is already an expense category called “Food & Drinks”.',
    });
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), createDefaultCategories());
  });

  test('gives every category a unique id', () => {
    const store = createCategoryStore(temporaryFile('categories.json'));
    const ids = ['Pets', 'Pets!', '!!!', '???'].map((name) => store.addCategory({ name, type: 'expense' }).category.id);
    assert.deepEqual(ids, ['expense-pets', 'expense-pets-2', 'expense-custom', 'expense-custom-2']);
  });

  describe('POST /api/categories', () => {
    let server;
    let store;
    const headers = { 'Content-Type': 'application/json' };
    const post = (body) => fetch(server.baseUrl, { method: 'POST', headers, body: JSON.stringify(body) });

    before(async () => {
      store = createCategoryStore(temporaryFile('categories.json'));
      server = await startServer(createCategoriesRouter(store), '/api/categories');
    });
    after(() => server.close());

    test('creates a valid category with 201 and lists it', async () => {
      const response = await post({ name: 'Side hustle', type: 'income' });
      assert.equal(response.status, 201);
      const category = await response.json();
      assert.deepEqual(category, { id: 'income-side-hustle', name: 'Side hustle', type: 'income', isDefault: false });

      const { categories } = await (await fetch(server.baseUrl)).json();
      assert.deepEqual(categories.at(-1), category);
    });

    test('rejects invalid input with 400 and a clear message', async () => {
      const cases = [
        [{ name: 'Pets' }, 'Choose whether this category is for expenses or income.'],
        [{ name: '   ', type: 'expense' }, 'Enter a category name.'],
        [{ name: 'x'.repeat(31), type: 'expense' }, 'Category names can be at most 30 characters.'],
        [{ name: 'SIDE HUSTLE', type: 'income' }, 'There is already an income category called “Side hustle”.'],
      ];
      for (const [body, message] of cases) {
        const response = await post(body);
        assert.equal(response.status, 400, message);
        assert.deepEqual(await response.json(), { message });
      }
      assert.equal(store.readCategories().length, 11, 'nothing extra was saved');
    });

    test('changing a custom category is not supported yet (405)', async () => {
      const response = await fetch(`${server.baseUrl}/income-side-hustle`, { method: 'DELETE' });
      assert.equal(response.status, 405);
    });
  });

  test('a new category is available straight away when recording an expense', async (t) => {
    const categoryStore = createCategoryStore(temporaryFile('categories.json'));
    let storedTransactions = [];
    const router = createExpensesRouter({
      readTransactions: () => storedTransactions,
      writeTransactions: (transactions) => { storedTransactions = transactions; },
      readCategoryNames: categoryStore.readCategoryNames,
    });
    const server = await startServer(router, '/api/expenses');
    t.after(() => server.close());

    const body = JSON.stringify({ description: 'Vet visit', amountCents: 4500, date: '2026-12-15', category: 'Pets' });
    const headers = { 'Content-Type': 'application/json' };
    assert.equal((await fetch(server.baseUrl, { method: 'POST', headers, body })).status, 400);

    categoryStore.addCategory({ name: 'Pets', type: 'expense' });
    const created = await fetch(server.baseUrl, { method: 'POST', headers, body });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).category, 'Pets');
  });
});
