import { ArrowDownLeft, ArrowUpRight, Briefcase, Car, CircleEllipsis, Clapperboard, Coffee, Gift, Laptop, Lock, Pencil, Plus, ReceiptText, ShoppingBag, Trash2, Wallet, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

// Mirrors countCategoryRecords and categoryInUseMessage in backend/src/categories.js.
export function countCategoryRecords(category, transactions) {
  return transactions.filter((item) => item.type === category.type && item.category === category.name).length;
}

export function categoryInUseMessage(name, recordCount) {
  return recordCount === 1
    ? `"${name}" is used by 1 record. Move or delete that record first.`
    : `"${name}" is used by ${recordCount} records. Move or delete those records first.`;
}

function CategoryNameField({ name, setName, placeholder }) {
  const input = useRef(null);
  const nameLength = name.trim().length;

  // showModal() runs after this field mounts and focuses the close button, so focus the name on the next frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => input.current?.select());
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <label className="field">Name
      <input ref={input} name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder={placeholder} aria-describedby="category-name-hint" />
      <small id="category-name-hint" className={nameLength > maxCategoryNameLength ? 'field-hint over-limit' : 'field-hint'}>{nameLength}/{maxCategoryNameLength} characters</small>
    </label>
  );
}

function AddCategoryDialog({ categories, onSave, onClose }) {
  const [type, setType] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
          <CategoryNameField name={name} setName={setName} placeholder="e.g. Pets" />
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

function RenameCategoryDialog({ category, categories, onSave, onClose }) {
  const [name, setName] = useState(category.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const otherCategories = categories.filter(({ id }) => id !== category.id);
    const problem = validateCategoryFields({ name, type: category.type }, otherCategories);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      await onSave(category, name.trim());
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="Rename category" onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          <p className="dialog-copy">This is an {category.type} category. Records that use it will show the new name.</p>
          <CategoryNameField name={name} setName={setName} placeholder={category.name} />
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving...' : 'Save name'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteCategoryDialog({ category, recordCount, onDelete, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirmDelete() {
    setBusy(true);
    setError('');
    try {
      await onDelete(category);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  if (recordCount > 0) {
    return (
      <Dialog title="Category in use" onClose={onClose}>
        <div className="confirm-dialog">
          <p role="alert">{categoryInUseMessage(category.name, recordCount)}</p>
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" onClick={onClose} autoFocus>Close</button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Delete category?" onClose={onClose} busy={busy}>
      <div className="confirm-dialog">
        <p>Delete <strong>{category.name}</strong>? It will be removed from the {category.type} category list.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose} autoFocus>Cancel</button>
          <button type="button" className="button button-danger" disabled={busy} onClick={confirmDelete}>{busy ? 'Deleting...' : 'Delete category'}</button>
        </div>
      </div>
    </Dialog>
  );
}

function CategoryPanel({ title, description, categories, onRename, onDelete }) {
  const titleId = `${title.toLowerCase().replaceAll(' ', '-')}-title`;
  return (
    <section className="panel category-panel" aria-labelledby={titleId}>
      <div className="panel-header">
        <div><h2 id={titleId}>{title}</h2><p>{description}</p></div>
      </div>
      <ul className="category-list">
        {categories.map((category) => {
          const { id, name, type, isDefault } = category;
          const [Icon, tone] = categoryIcon(name, type);
          return (
            <li key={id}>
              <span className={`transaction-icon tone-${tone}`}><Icon size={18} aria-hidden="true" /></span>
              <strong>{name}</strong>
              {isDefault ? <span className="category-badge"><Lock size={13} aria-hidden="true" />Default</span> : (
                <span className="category-actions">
                  <button type="button" className="icon-button" aria-label={`Rename category ${name}`} onClick={() => onRename(category)}><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="icon-button" aria-label={`Delete category ${name}`} onClick={() => onDelete(category)}><Trash2 size={16} aria-hidden="true" /></button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CategoriesList({ transactions, onCategoryAdded, onCategoryRenamed, onCategoryDeleted }) {
  const [categories, setCategories] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [dialog, setDialog] = useState(null);
  const closeDialog = () => setDialog(null);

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
    closeDialog();
    onCategoryAdded(category);
  }

  async function renameCategory(category, name) {
    const renamed = await request(`/categories/${encodeURIComponent(category.id)}`, { method: 'PUT', body: { name } });
    setCategories((previous) => previous.map((item) => (item.id === renamed.id ? renamed : item)));
    closeDialog();
    if (renamed.name !== category.name) onCategoryRenamed(category, renamed);
  }

  async function deleteCategory(category) {
    await request(`/categories/${encodeURIComponent(category.id)}`, { method: 'DELETE' });
    setCategories((previous) => previous.filter((item) => item.id !== category.id));
    closeDialog();
    onCategoryDeleted(category);
  }

  if (loadError) return <section className="panel load-panel"><p role="alert">{loadError}</p></section>;
  if (!categories) return <section className="panel load-panel" role="status">Loading categories…</section>;

  return (
    <>
      <div className="category-toolbar">
        <p className="category-note"><Lock size={16} aria-hidden="true" />Default categories are built in and can't be renamed or deleted. Categories you add can be renamed or deleted.</p>
        <button type="button" className="button button-primary" onClick={() => setDialog({ kind: 'add' })}><Plus size={19} aria-hidden="true" />Add category</button>
      </div>
      <div className="category-panels">
        {categoryGroups.map(({ type, title, description }) => (
          <CategoryPanel
            key={type}
            title={title}
            description={description}
            categories={categories.filter((category) => category.type === type)}
            onRename={(category) => setDialog({ kind: 'rename', category })}
            onDelete={(category) => setDialog({ kind: 'delete', category })}
          />
        ))}
      </div>
      {dialog?.kind === 'add' && <AddCategoryDialog categories={categories} onSave={addCategory} onClose={closeDialog} />}
      {dialog?.kind === 'rename' && <RenameCategoryDialog category={dialog.category} categories={categories} onSave={renameCategory} onClose={closeDialog} />}
      {dialog?.kind === 'delete' && (
        <DeleteCategoryDialog
          category={dialog.category}
          recordCount={countCategoryRecords(dialog.category, transactions)}
          onDelete={deleteCategory}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
