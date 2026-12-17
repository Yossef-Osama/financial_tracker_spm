import { ArrowDownLeft, ArrowUpRight, Briefcase, Car, CircleEllipsis, Clapperboard, Coffee, Gift, Laptop, Lock, Plus, ReceiptText, ShoppingBag, Wallet, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog } from './dialog.jsx';
import { request } from './tracker.js';

const maxCategoryNameLength = 30;

const categoryStyles = {
  'Food & Drinks': [Coffee, 'amber'],
  Transportation: [Car, 'blue'],
  Shopping: [ShoppingBag, 'rose'],
  'Bills & Utilities': [Zap, 'violet'],
  Entertainment: [Clapperboard, 'violet'],
  Salary: [Briefcase, 'green'],
  Allowance: [Wallet, 'green'],
  Freelance: [Laptop, 'green'],
  Gifts: [Gift, 'green'],
  Others: [CircleEllipsis, 'green'],
};

export function categoryIcon(category, type) {
  if (Object.hasOwn(categoryStyles, category)) return categoryStyles[category];
  return type === 'income' ? [ArrowDownLeft, 'green'] : [ReceiptText, 'blue'];
}

const categoryGroups = [
  { type: 'expense', title: 'Expense categories', description: 'Shown when you record an expense.' },
  { type: 'income', title: 'Income categories', description: 'Shown when you record income.' },
];

// Mirrors validateNewCategory in backend/src/categories.js so mistakes show before saving.
export function validateCategoryFields({ name, type }, categories) {
  if (type !== 'expense' && type !== 'income') return 'Choose whether this category is for expenses or income.';
  const trimmedName = name.trim();
  if (!trimmedName) return 'Enter a category name.';
  if (trimmedName.length > maxCategoryNameLength) return `Category names can be at most ${maxCategoryNameLength} characters.`;
  const duplicate = categories.find((category) => category.type === type && category.name.toLowerCase() === trimmedName.toLowerCase());
  if (duplicate) return `There is already an ${type} category called "${duplicate.name}".`;
  return null;
}

function AddCategoryDialog({ categories, onSave, onClose }) {
  const [type, setType] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameLength = name.trim().length;

  async function submit(event) {
    event.preventDefault();
    const problem = validateCategoryFields({ name, type }, categories);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      await onSave({ name: name.trim(), type });
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="Add category" onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          <legend>Category type</legend>
          <div className="type-picker">
            <label><input type="radio" name="type" value="expense" checked={type === 'expense'} onChange={() => setType('expense')} /><span><ArrowUpRight size={18} aria-hidden="true" />Expense</span></label>
            <label><input type="radio" name="type" value="income" checked={type === 'income'} onChange={() => setType('income')} /><span><ArrowDownLeft size={18} aria-hidden="true" />Income</span></label>
          </div>
          <label className="field">Name
            <input name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Pets" aria-describedby="category-name-hint" autoFocus />
            <small id="category-name-hint" className={nameLength > maxCategoryNameLength ? 'field-hint over-limit' : 'field-hint'}>{nameLength}/{maxCategoryNameLength} characters</small>
          </label>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving...' : 'Add category'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function CategoryPanel({ title, description, categories }) {
  const titleId = `${title.toLowerCase().replaceAll(' ', '-')}-title`;
  return (
    <section className="panel category-panel" aria-labelledby={titleId}>
      <div className="panel-header">
        <div><h2 id={titleId}>{title}</h2><p>{description}</p></div>
      </div>
      <ul className="category-list">
        {categories.map(({ id, name, type, isDefault }) => {
          const [Icon, tone] = categoryIcon(name, type);
          return (
            <li key={id}>
              <span className={`transaction-icon tone-${tone}`}><Icon size={18} aria-hidden="true" /></span>
              <strong>{name}</strong>
              {isDefault && <span className="category-badge"><Lock size={13} aria-hidden="true" />Default</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CategoriesList({ onCategoryAdded }) {
  const [categories, setCategories] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    request('/categories', { signal: controller.signal })
      .then((payload) => setCategories(payload.categories))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Could not load categories. Check that the backend is running.');
      });
    return () => controller.abort();
  }, []);

  async function addCategory(fields) {
    const category = await request('/categories', { method: 'POST', body: fields });
    setCategories((previous) => [...previous, category]);
    setAdding(false);
    onCategoryAdded(category);
  }

  if (loadError) return <section className="panel load-panel"><p role="alert">{loadError}</p></section>;
  if (!categories) return <section className="panel load-panel" role="status">Loading categories…</section>;

  return (
    <>
      <div className="category-toolbar">
        <p className="category-note"><Lock size={16} aria-hidden="true" />Default categories are built in and can't be renamed or deleted.</p>
        <button type="button" className="button button-primary" onClick={() => setAdding(true)}><Plus size={19} aria-hidden="true" />Add category</button>
      </div>
      <div className="category-panels">
        {categoryGroups.map(({ type, title, description }) => (
          <CategoryPanel
            key={type}
            title={title}
            description={description}
            categories={categories.filter((category) => category.type === type)}
          />
        ))}
      </div>
      {adding && <AddCategoryDialog categories={categories} onSave={addCategory} onClose={() => setAdding(false)} />}
    </>
  );
}
