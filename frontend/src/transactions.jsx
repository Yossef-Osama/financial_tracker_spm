import { ArrowDownLeft, ArrowUpRight, Car, Coffee, House, Pencil, Plus, ReceiptText, Search, ShoppingBag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Select } from './finance-visuals.jsx';
import { dayKey, displayDate, money } from './tracker.js';

const categoryIcons = {
  Housing: [House, 'violet'],
  'Food & dining': [Coffee, 'amber'],
  Shopping: [ShoppingBag, 'rose'],
  Transport: [Car, 'blue'],
  Entertainment: [ReceiptText, 'violet'],
};

export function Transactions({ transactions, recent, onAdd, onEdit }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const search = query.trim().toLowerCase();
  const filtered = transactions.filter((item) => (
    (type === 'all' || item.type === type) && `${item.description} ${item.category}`.toLowerCase().includes(search)
  ));
  const visible = recent ? transactions.slice(0, 5) : filtered;

  return (
    <section className="panel transaction-panel" aria-labelledby="transaction-title">
      <div className="panel-header">
        <div>
          <h2 id="transaction-title">{recent ? 'Recent transactions' : 'Transaction history'}</h2>
          <p>{recent ? 'Your latest income and expenses' : `${visible.length} ${visible.length === 1 ? 'transaction' : 'transactions'}`}</p>
        </div>
        {recent && <a className="button button-secondary view-all" href="#transactions">View all</a>}
      </div>
      {!recent && (
        <div className="transaction-filters">
          <label className="search-field"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search transactions" placeholder="Search transactions" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <Select aria-label="Transaction type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="all">All types</option><option value="income">Income</option><option value="expense">Expenses</option>
          </Select>
        </div>
      )}
      {visible.length ? (
        <table>
          <thead><tr><th scope="col">Transaction</th><th scope="col" className="transaction-detail">Category</th><th scope="col" className="transaction-detail">Date</th><th scope="col" className="amount-cell">Amount</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {visible.map((item) => {
              const income = item.type === 'income';
              const [Icon, color] = income ? [ArrowDownLeft, 'green'] : categoryIcons[item.category] ?? [ReceiptText, 'blue'];
              return (
                <tr key={item.id}>
                  <th scope="row">
                    <div className="transaction-name"><span className={`transaction-icon tone-${color}`}><Icon size={18} aria-hidden="true" /></span><div><strong>{item.description}</strong><span className="mobile-details">{item.category} · {displayDate(item.date)}</span></div></div>
                  </th>
                  <td className="transaction-detail"><span className="category-tag">{item.category}</span></td>
                  <td className="transaction-detail muted">{displayDate(item.date)}</td>
                  <td className={`amount-cell ${income ? 'income-amount' : ''}`}>{income ? '+' : '−'}{money(item.amountCents)}</td>
                  <td className="row-action"><button type="button" className="icon-button" aria-label={`Edit ${item.description}, ${displayDate(item.date)}`} onClick={() => onEdit(item)}><Pencil size={16} aria-hidden="true" /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="empty-state transaction-empty">
          <ReceiptText size={27} aria-hidden="true" />
          <strong>{transactions.length ? 'No matching transactions' : 'No transactions yet'}</strong>
          <p>{transactions.length ? 'Try a different search or filter.' : 'Add an income or expense to start tracking your money.'}</p>
          {!transactions.length && <button type="button" className="button button-primary" onClick={onAdd}><Plus size={17} />Add a transaction</button>}
        </div>
      )}
    </section>
  );
}

function Dialog({ title, onClose, busy, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="dialog-heading"><h2 id="dialog-title">{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
      {children}
    </dialog>
  );
}

export function TransactionDialog({ transaction, categories, onSave, onDelete, onClose }) {
  const editing = Boolean(transaction);
  const [type, setType] = useState(transaction?.type ?? 'expense');
  const [category, setCategory] = useState(transaction?.category ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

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
    const description = fields.get('description').trim();
    const amount = fields.get('amount').trim();
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount);
    const amountCents = match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : 0;
    if (!description) return setError('Enter a description.');
    if (!amountCents || amountCents > 10_000_000_000) return setError('Enter an amount between $0.01 and $100,000,000.00 with up to two decimal places.');
    return perform(() => onSave({ type, category, description, date: fields.get('date'), amountCents }, transaction?.id));
  }

  return (
    <Dialog title={confirm ? 'Delete transaction?' : editing ? 'Edit transaction' : 'Add transaction'} onClose={onClose} busy={busy}>
      {confirm ? (
        <div className="confirm-dialog">
          <p>Delete <strong>{transaction.description}</strong> for {money(transaction.amountCents)}? This will update your totals.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setConfirm(false); setError(''); }}>Back</button>
            <button type="button" className="button button-danger" disabled={busy} onClick={() => perform(() => onDelete(transaction.id))}>{busy ? 'Deleting…' : 'Delete transaction'}</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <legend>Transaction type</legend>
            <div className="type-picker">
              <label><input type="radio" name="type" value="expense" checked={type === 'expense'} onChange={() => { setType('expense'); setCategory(''); }} /><span><ArrowUpRight size={18} />Expense</span></label>
              <label><input type="radio" name="type" value="income" checked={type === 'income'} onChange={() => { setType('income'); setCategory(''); }} /><span><ArrowDownLeft size={18} />Income</span></label>
            </div>
            <label className="field">Description<input name="description" defaultValue={transaction?.description} placeholder="e.g. Weekly groceries" required maxLength={100} autoFocus /></label>
            <div className="field-pair">
              <label className="field">Amount (USD)<input name="amount" inputMode="decimal" placeholder="0.00" defaultValue={editing ? (transaction.amountCents / 100).toFixed(2) : ''} required /></label>
              <label className="field">Date<input type="date" name="date" defaultValue={transaction?.date ?? dayKey(new Date())} required /></label>
            </div>
            <label className="field">Category
              <Select name="category" value={category} onChange={(event) => setCategory(event.target.value)} required>
                <option value="" disabled>Select a category</option>
                {categories[type].map((value) => <option value={value} key={value}>{value}</option>)}
              </Select>
            </label>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            {editing && <button type="button" className="button text-danger" disabled={busy} onClick={() => { setConfirm(true); setError(''); }}>Delete</button>}
            <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add transaction'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function ClearSampleDialog({ onClear, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function clear() {
    setBusy(true);
    setError('');
    try {
      await onClear();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Clear sample data?" onClose={onClose} busy={busy}>
      <div className="confirm-dialog">
        <p>This removes the example transactions from your tracker and recalculates your totals.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="button button-secondary" type="button" disabled={busy} onClick={onClose} autoFocus>Cancel</button><button className="button button-danger" type="button" disabled={busy} onClick={clear}>{busy ? 'Clearing…' : 'Clear sample data'}</button></div>
      </div>
    </Dialog>
  );
}
