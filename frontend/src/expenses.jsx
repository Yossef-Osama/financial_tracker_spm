import { ArrowDownUp, Pencil, Plus, ReceiptText, Search, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog } from './dialog.jsx';
import { Select } from './finance-visuals.jsx';
import { dayKey, displayDate, money, parseAmountToCents, request } from './tracker.js';

export { parseAmountToCents } from './tracker.js';

function expenseFormDefaults(expense, categories) {
  return {
    amount: (expense.amountCents / 100).toFixed(2),
    category: categories.includes(expense.category) ? expense.category : '',
    date: expense.date,
    description: expense.description ?? '',
  };
}

function validateExpenseFields({ amount, category, date, description = '' }, categories) {
  const trimmedDescription = String(description ?? '').trim();
  const amountCents = parseAmountToCents(amount);

  if (amountCents === null || amountCents < 1) {
    return 'Enter a positive amount with up to two decimal places.';
  }
  if (!categories.includes(category)) {
    return 'Choose a category.';
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Choose a date.';
  }
  if (trimmedDescription.length > 100) {
    return 'Description must be 100 characters or fewer.';
  }

  return {
    type: 'expense',
    category,
    description: trimmedDescription || category,
    date,
    amountCents,
  };
}

function ExpenseFormFields({ categories, category, setCategory, defaults, busy }) {
  return (
    <fieldset disabled={busy}>
      <div className="field-pair">
        <label className="field">Amount (RM)<input name="amount" inputMode="decimal" placeholder="0.00" defaultValue={defaults.amount} required autoFocus /></label>
        <label className="field">Date<input type="date" name="date" defaultValue={defaults.date} required /></label>
      </div>
      <label className="field">Category
        <Select name="category" value={category} onChange={(event) => setCategory(event.target.value)} required>
          <option value="" disabled>Select a category</option>
          {categories.map((value) => <option value={value} key={value}>{value}</option>)}
        </Select>
      </label>
      <label className="field">Description (optional)<input name="description" placeholder="e.g. Weekly groceries" maxLength={100} defaultValue={defaults.description} /></label>
    </fieldset>
  );
}

// ---- Search and filter expenses ---------------------------------------------
export const emptyExpenseFilters = {
  query: '', category: 'all', from: '', to: '', minAmount: '', maxAmount: '', sort: 'newest',
};

const expenseSortOrders = {
  newest: (a, b) => b.date.localeCompare(a.date),
  oldest: (a, b) => a.date.localeCompare(b.date),
  highest: (a, b) => b.amountCents - a.amountCents,
  lowest: (a, b) => a.amountCents - b.amountCents,
};

// An empty box means "no limit"; anything that is not a valid amount returns null.
function optionalCents(value) {
  return String(value ?? '').trim() ? parseAmountToCents(value) : undefined;
}

// Returns a message when the filters can't be applied as typed, or '' when they are fine.
export function expenseFilterProblem(filters) {
  const min = optionalCents(filters.minAmount);
  const max = optionalCents(filters.maxAmount);
  if (min === null) return 'Enter a valid minimum amount, such as 10 or 10.50.';
  if (max === null) return 'Enter a valid maximum amount, such as 100 or 99.99.';
  if (min !== undefined && max !== undefined && min > max) return 'The minimum amount is more than the maximum.';
  if (filters.from && filters.to && filters.from > filters.to) return 'The start date is after the end date.';
  return '';
}

// True when any filter (other than the sort order) is set.
export function hasExpenseFilters(filters) {
  return Object.keys(emptyExpenseFilters).some((key) => key !== 'sort' && filters[key] !== emptyExpenseFilters[key]);
}

// Returns a new, sorted array with the expenses that match every filter.
// The search text is matched against the description, category and amount (e.g. "12.50").
export function filterExpenses(expenses, filters = emptyExpenseFilters) {
  const { query, category, from, to, minAmount, maxAmount, sort } = { ...emptyExpenseFilters, ...filters };
  const search = query.trim().toLowerCase();
  const min = optionalCents(minAmount);
  const max = optionalCents(maxAmount);
  return expenses
    .filter((item) => (
      (category === 'all' || item.category === category)
      && (!from || item.date >= from)
      && (!to || item.date <= to)
      && (min == null || item.amountCents >= min)
      && (max == null || item.amountCents <= max)
      && (!search || `${item.description ?? ''} ${item.category} ${(item.amountCents / 100).toFixed(2)}`.toLowerCase().includes(search))
    ))
    .sort(expenseSortOrders[sort] ?? expenseSortOrders.newest);
}

function ExpenseFilters({ filters, categories, onChange, onClear, problem }) {
  const active = hasExpenseFilters(filters);
  return (
    <div className="transaction-filters expense-filters" role="search" aria-label="Search and filter expenses">
      <label className="search-field">
        <Search size={17} aria-hidden="true" />
        <input type="search" aria-label="Search expenses" placeholder="Search expenses" value={filters.query} onChange={(event) => onChange('query', event.target.value)} />
      </label>
      <Select aria-label="Filter by category" value={filters.category} onChange={(event) => onChange('category', event.target.value)}>
        <option value="all">All categories</option>
        {categories.map((name) => <option value={name} key={name}>{name}</option>)}
      </Select>
      <label className="date-filter">From<input type="date" aria-label="From date" value={filters.from} max={filters.to || undefined} onChange={(event) => onChange('from', event.target.value)} /></label>
      <label className="date-filter">To<input type="date" aria-label="To date" value={filters.to} min={filters.from || undefined} onChange={(event) => onChange('to', event.target.value)} /></label>
      <label className="date-filter">Min<input className="amount-filter" inputMode="decimal" aria-label="Minimum amount" placeholder="0.00" value={filters.minAmount} onChange={(event) => onChange('minAmount', event.target.value)} /></label>
      <label className="date-filter">Max<input className="amount-filter" inputMode="decimal" aria-label="Maximum amount" placeholder="0.00" value={filters.maxAmount} onChange={(event) => onChange('maxAmount', event.target.value)} /></label>
      <Select icon={ArrowDownUp} aria-label="Sort expenses" value={filters.sort} onChange={(event) => onChange('sort', event.target.value)}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
        <option value="highest">Highest amount</option>
        <option value="lowest">Lowest amount</option>
      </Select>
      {active && (
        <button type="button" className="button button-secondary clear-filters" onClick={onClear}>
          <X size={16} aria-hidden="true" />Clear filters
        </button>
      )}
      {problem && <p className="form-error filter-error" role="alert">{problem}</p>}
    </div>
  );
}

export function ExpensesList({ reloadToken = 0, onAdd, onEdit, onDelete }) {
  const [expenses, setExpenses] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [filters, setFilters] = useState(emptyExpenseFilters);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    request('/expenses', { signal: controller.signal })
      .then((payload) => {
        setExpenses(payload.expenses);
        setCategories(payload.categories ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Could not load expenses. Check that the backend is running.');
      });
    return () => controller.abort();
  }, [reloadToken]);

  const allExpenses = expenses ?? [];
  const filtered = filterExpenses(allExpenses, filters);
  const filtering = hasExpenseFilters(filters);
  const filteredTotal = filtered.reduce((sum, item) => sum + item.amountCents, 0);
  // Older category names that are still on saved expenses stay available in the filter.
  const categoryOptions = [...new Set([...categories, ...allExpenses.map((item) => item.category)])];
  const updateFilter = (key, value) => setFilters((previous) => ({ ...previous, [key]: value }));
  const clearFilters = () => setFilters((previous) => ({ ...emptyExpenseFilters, sort: previous.sort }));

  let countLabel = 'Loading…';
  if (expenses != null) {
    countLabel = filtering
      ? `${filtered.length} of ${allExpenses.length} expenses · ${money(filteredTotal)} total`
      : `${allExpenses.length === 1 ? '1 expense' : `${allExpenses.length} expenses`} · ${money(filteredTotal)} total`;
  }

  return (
    <section className="panel transaction-panel" aria-labelledby="expenses-title">
      <div className="panel-header">
        <div>
          <h2 id="expenses-title">Your expenses</h2>
          <p aria-live="polite">{countLabel}</p>
        </div>
        <button type="button" className="button button-primary" onClick={onAdd}>
          <Plus size={17} aria-hidden="true" />Add Expense
        </button>
      </div>

      {allExpenses.length > 0 && (
        <ExpenseFilters
          filters={filters}
          categories={categoryOptions}
          onChange={updateFilter}
          onClear={clearFilters}
          problem={expenseFilterProblem(filters)}
        />
      )}
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      {expenses == null && !loadError ? (
        <div className="empty-state transaction-empty" role="status">Loading expenses…</div>
      ) : null}
      {filtered.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col">Expense</th>
              <th scope="col" className="transaction-detail">Category</th>
              <th scope="col" className="transaction-detail">Date</th>
              <th scope="col" className="amount-cell">Amount</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <th scope="row">
                  <div className="transaction-name">
                    <span className="transaction-icon tone-blue"><ReceiptText size={18} aria-hidden="true" /></span>
                    <div>
                      <strong>{item.description || item.category}</strong>
                      <span className="mobile-details">{item.category} · {displayDate(item.date)}</span>
                    </div>
                  </div>
                </th>
                <td className="transaction-detail"><span className="category-tag">{item.category}</span></td>
                <td className="transaction-detail muted">{displayDate(item.date)}</td>
                <td className="amount-cell">−{money(item.amountCents)}</td>
                <td className="row-action">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit expense ${item.description || item.category}`}
                    onClick={() => onEdit(item)}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete expense ${item.description || item.category}`}
                    onClick={() => onDelete(item)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : allExpenses.length ? (
        <div className="empty-state transaction-empty">
          <Search size={27} aria-hidden="true" />
          <strong>No matching expenses</strong>
          <p>Try a different search or filter.</p>
          <button type="button" className="button button-secondary" onClick={clearFilters}>Clear filters</button>
        </div>
      ) : expenses ? (
        <div className="empty-state transaction-empty">
          <ReceiptText size={27} aria-hidden="true" />
          <strong>No expenses yet</strong>
          <p>Add an expense to start tracking your spending.</p>
          <button type="button" className="button button-primary" onClick={onAdd}>
            <Plus size={17} aria-hidden="true" />Add Expense
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function AddExpenseDialog({ categories, onSave, onClose }) {
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = validateExpenseFields({
      amount: fields.get('amount'),
      category,
      date: fields.get('date'),
      description: fields.get('description'),
    }, categories);
    if (typeof result === 'string') return setError(result);
    return perform(() => onSave(result));
  }

  return (
    <Dialog title="Add Expense" onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <ExpenseFormFields
          categories={categories}
          category={category}
          setCategory={setCategory}
          defaults={{ amount: '', date: dayKey(new Date()), description: '' }}
          busy={busy}
        />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Add Expense'}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function EditExpenseDialog({ expense, categories, onSave, onClose }) {
  const defaults = expenseFormDefaults(expense, categories);
  const [category, setCategory] = useState(defaults.category);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = validateExpenseFields({
      amount: fields.get('amount'),
      category,
      date: fields.get('date'),
      description: fields.get('description'),
    }, categories);
    if (typeof result === 'string') return setError(result);
    return perform(() => onSave(result, expense.id));
  }

  return (
    <Dialog title="Edit Expense" onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <ExpenseFormFields
          categories={categories}
          category={category}
          setCategory={setCategory}
          defaults={defaults}
          busy={busy}
        />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function DeleteExpenseDialog({ expense, onDelete, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirmDelete() {
    setBusy(true);
    setError('');
    try {
      await onDelete(expense.id);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="Delete expense?" onClose={onClose} busy={busy}>
      <div className="confirm-dialog">
        <p>
          Delete <strong>{expense.description || expense.category}</strong>
          {' '}for {money(expense.amountCents)} on {displayDate(expense.date)}? This will update your totals.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose} autoFocus>Cancel</button>
          <button type="button" className="button button-danger" disabled={busy} onClick={confirmDelete}>
            {busy ? 'Deleting…' : 'Delete expense'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}