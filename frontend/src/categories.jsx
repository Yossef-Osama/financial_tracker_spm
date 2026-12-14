import { ArrowDownLeft, Briefcase, Car, CircleEllipsis, Clapperboard, Coffee, Gift, Laptop, Lock, ReceiptText, ShoppingBag, Wallet, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { request } from './tracker.js';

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

export function CategoriesList() {
  const [categories, setCategories] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request('/categories', { signal: controller.signal })
      .then((payload) => setCategories(payload.categories))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Could not load categories. Check that the backend is running.');
      });
    return () => controller.abort();
  }, []);

  if (loadError) return <section className="panel load-panel"><p role="alert">{loadError}</p></section>;
  if (!categories) return <section className="panel load-panel" role="status">Loading categories…</section>;

  return (
    <>
      <p className="category-note"><Lock size={16} aria-hidden="true" />Default categories are built in and can’t be renamed or deleted.</p>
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
    </>
  );
}
