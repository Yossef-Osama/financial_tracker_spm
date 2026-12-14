import { Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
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

export function ExpensesList({ reloadToken = 0, onAdd, onEdit, onDelete }) {
  const [expenses, setExpenses] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    request('/expenses', { signal: controller.signal })
      .then((payload) => setExpenses(payload.expenses))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Could not load expenses. Check that the backend is running.');
      });
    return () => controller.abort();
  }, [reloadToken]);

  return (
    <section className="panel transaction-panel" aria-labelledby="expenses-title">
      <div className="panel-header">
        <div>
          <h2 id="expenses-title">Your expenses</h2>
          <p>
            {expenses == null
              ? 'Loading…'
              : expenses.length === 1 ? '1 expense' : `${expenses.length} expenses`}
          </p>
        </div>
        <button type="button" className="button button-primary" onClick={onAdd}>
          <Plus size={17} aria-hidden="true" />Add Expense
        </button>
      </div>

      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      {expenses == null && !loadError ? (
        <div className="empty-state transaction-empty" role="status">Loading expenses…</div>
      ) : null}
      {expenses?.length ? (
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
            {expenses.map((item) => (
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
