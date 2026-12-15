import { Router } from 'express';
import { createJsonStore } from './json-store.js';

export const categoryTypes = Object.freeze(['expense', 'income']);
export const maxCategoryNameLength = 30;

export const defaultCategoryNames = Object.freeze({
  expense: Object.freeze(['Food & Drinks', 'Transportation', 'Shopping', 'Bills & Utilities', 'Entertainment']),
  income: Object.freeze(['Salary', 'Allowance', 'Freelance', 'Gifts', 'Others']),
});

// Category names used before FT-11, mapped to the default category that replaces them.
export const legacyCategoryNames = Object.freeze({
  'Food & dining': 'Food & Drinks',
  Transport: 'Transportation',
  'Bills & utilities': 'Bills & Utilities',
  Housing: 'Bills & Utilities',
  Investments: 'Others',
  'Other income': 'Others',
});

const defaultCategoryMessage = 'Default categories cannot be renamed or deleted.';

export function categoryId(type, name) {
  const slug = name.toLowerCase().replaceAll('&', 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${type}-${slug}`;
}

export function createDefaultCategories() {
  return categoryTypes.flatMap((type) => defaultCategoryNames[type].map((name) => ({
    id: categoryId(type, name),
    name,
    type,
    isDefault: true,
  })));
}

function isCustomCategory(category, defaultIds) {
  return typeof category?.id === 'string'
    && !defaultIds.has(category.id)
    && typeof category.name === 'string'
    && categoryTypes.includes(category.type)
    && category.isDefault !== true;
}

// Defaults always come first, in their defined order and with their defined names,
// so a missing or edited default in the data file is restored.
export function withDefaultCategories(storedCategories) {
  const defaults = createDefaultCategories();
  const defaultIds = new Set(defaults.map(({ id }) => id));
  const custom = Array.isArray(storedCategories)
    ? storedCategories.filter((category) => isCustomCategory(category, defaultIds))
    : [];
  return [...defaults, ...custom];
}

export function groupCategoryNames(categories) {
  const groups = Object.fromEntries(categoryTypes.map((type) => [type, []]));
  for (const { name, type } of categories) groups[type]?.push(name);
  return groups;
}

export function migrateLegacyCategories(transactions) {
  let changed = false;
  const migrated = transactions.map((transaction) => {
    const replacement = legacyCategoryNames[transaction.category];
    if (!replacement || !defaultCategoryNames[transaction.type]?.includes(replacement)) return transaction;
    changed = true;
    return { ...transaction, category: replacement };
  });
  return { transactions: migrated, changed };
}

const sameName = (first, second) => first.toLowerCase() === second.toLowerCase();

// Returns an error message, or the cleaned fields of a valid new category.
export function validateNewCategory(input, categories) {
  const { name, type } = input ?? {};
  if (!categoryTypes.includes(type)) return 'Choose whether this category is for expenses or income.';
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) return 'Enter a category name.';
  if (trimmedName.length > maxCategoryNameLength) {
    return `Category names can be at most ${maxCategoryNameLength} characters.`;
  }
  const duplicate = categories.find((category) => category.type === type && sameName(category.name, trimmedName));
  if (duplicate) return `There is already an ${type} category called “${duplicate.name}”.`;
  return { name: trimmedName, type };
}

function uniqueCategoryId(type, name, categories) {
  const usedIds = new Set(categories.map(({ id }) => id));
  const baseId = categoryId(type, name).replace(/-$/, '-custom');
  let id = baseId;
  for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${baseId}-${suffix}`;
  return id;
}

export function createCategoryStore(file) {
  const store = createJsonStore(file, createDefaultCategories);

  function readCategories() {
    const stored = store.read();
    const categories = withDefaultCategories(stored);
    if (JSON.stringify(stored) !== JSON.stringify(categories)) store.write(categories);
    return categories;
  }

  function addCategory(input) {
    const categories = readCategories();
    const result = validateNewCategory(input, categories);
    if (typeof result === 'string') return { error: result };
    const category = { id: uniqueCategoryId(result.type, result.name, categories), ...result, isDefault: false };
    store.write([...categories, category]);
    return { category };
  }

  return {
    readCategories,
    readCategoryNames: () => groupCategoryNames(readCategories()),
    addCategory,
  };
}

export function createCategoriesRouter({ readCategories, addCategory }) {
  const router = Router();

  router.get('/', (_request, response) => {
    response.json({ categories: readCategories() });
  });

  router.post('/', (request, response) => {
    const { category, error } = addCategory(request.body);
    if (error) return response.status(400).json({ message: error });
    response.status(201).json(category);
  });

  const findCategory = (id) => readCategories().find((category) => category.id === id);
  const notFound = (response) => response.status(404).json({ message: 'This category could not be found.' });

  router.get('/:id', (request, response) => {
    const category = findCategory(request.params.id);
    if (!category) return notFound(response);
    response.json(category);
  });

  function rejectChange(request, response) {
    const category = findCategory(request.params.id);
    if (!category) return notFound(response);
    if (category.isDefault) return response.status(403).json({ message: defaultCategoryMessage });
    response.set('Allow', 'GET').status(405).json({ message: 'Categories cannot be changed yet.' });
  }

  router.put('/:id', rejectChange);
  router.patch('/:id', rejectChange);
  router.delete('/:id', rejectChange);

  return router;
}
