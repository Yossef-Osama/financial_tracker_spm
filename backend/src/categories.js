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
const categoryNotFoundMessage = 'This category could not be found.';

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
  if (duplicate) return `There is already an ${type} category called "${duplicate.name}".`;
  return { name: trimmedName, type };
}

// A renamed category follows the same rules as a new one. Its own current name does not count as a duplicate,
// so the case of a name can be changed.
export function validateCategoryRename(input, category, categories) {
  const otherCategories = categories.filter(({ id }) => id !== category.id);
  return validateNewCategory({ name: input?.name, type: category.type }, otherCategories);
}

const isRecordOf = (record, category) => record.type === category.type && record.category === category.name;

export function countCategoryRecords(category, records) {
  return records.filter((record) => isRecordOf(record, category)).length;
}

export function categoryInUseMessage(name, recordCount) {
  return recordCount === 1
    ? `"${name}" is used by 1 record. Move or delete that record first.`
    : `"${name}" is used by ${recordCount} records. Move or delete those records first.`;
}

const noRecords = Object.freeze({ readTransactions: () => [], writeTransactions: () => {} });

function uniqueCategoryId(type, name, categories) {
  const usedIds = new Set(categories.map(({ id }) => id));
  const baseId = categoryId(type, name).replace(/-$/, '-custom');
  let id = baseId;
  for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${baseId}-${suffix}`;
  return id;
}

// records gives access to the saved transactions, so a rename can update them and a delete can check them.
export function createCategoryStore(file, records = noRecords) {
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

  function findCustomCategory(id, categories) {
    const category = categories.find((item) => item.id === id);
    if (!category) return { status: 404, error: categoryNotFoundMessage };
    if (category.isDefault) return { status: 403, error: defaultCategoryMessage };
    return { category };
  }

  function renameCategory(id, input) {
    const categories = readCategories();
    const found = findCustomCategory(id, categories);
    if (found.error) return found;
    const { category } = found;

    const result = validateCategoryRename(input, category, categories);
    if (typeof result === 'string') return { status: 400, error: result };
    if (result.name === category.name) return { category };

    const renamed = { ...category, name: result.name };
    const transactions = records.readTransactions();
    const renamedRecords = transactions.map((record) => (isRecordOf(record, category) ? { ...record, category: renamed.name } : record));
    store.write(categories.map((item) => (item.id === id ? renamed : item)));
    if (renamedRecords.some((record, index) => record !== transactions[index])) {
      try {
        records.writeTransactions(renamedRecords);
      } catch (error) {
        store.write(categories);
        throw error;
      }
    }
    return { category: renamed };
  }

  function deleteCategory(id) {
    const categories = readCategories();
    const found = findCustomCategory(id, categories);
    if (found.error) return found;
    const { category } = found;

    const recordCount = countCategoryRecords(category, records.readTransactions());
    if (recordCount > 0) return { status: 409, error: categoryInUseMessage(category.name, recordCount) };
    store.write(categories.filter((item) => item.id !== id));
    return { category };
  }

  return {
    readCategories,
    readCategoryNames: () => groupCategoryNames(readCategories()),
    addCategory,
    renameCategory,
    deleteCategory,
  };
}

export function createCategoriesRouter({ readCategories, addCategory, renameCategory, deleteCategory }) {
  const router = Router();
  const sendError = (response, { status, error }) => response.status(status).json({ message: error });

  router.get('/', (_request, response) => {
    response.json({ categories: readCategories() });
  });

  router.post('/', (request, response) => {
    const { category, error } = addCategory(request.body);
    if (error) return response.status(400).json({ message: error });
    response.status(201).json(category);
  });

  router.get('/:id', (request, response) => {
    const category = readCategories().find((item) => item.id === request.params.id);
    if (!category) return sendError(response, { status: 404, error: categoryNotFoundMessage });
    response.json(category);
  });

  function rename(request, response) {
    const result = renameCategory(request.params.id, request.body);
    if (result.error) return sendError(response, result);
    response.json(result.category);
  }

  router.put('/:id', rename);
  router.patch('/:id', rename);

  router.delete('/:id', (request, response) => {
    const result = deleteCategory(request.params.id);
    if (result.error) return sendError(response, result);
    response.sendStatus(204);
  });

  return router;
}
