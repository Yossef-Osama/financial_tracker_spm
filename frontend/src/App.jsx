import { ArrowUpRight, BarChart3, Beaker, CalendarDays, ChevronRight, CircleDollarSign, LayoutGrid, LockKeyhole, Plus, ReceiptText, Tags, Target, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CategoriesList } from './categories.jsx';
import { AddExpenseDialog, DeleteExpenseDialog, EditExpenseDialog, ExpensesList } from './expenses.jsx';
import { Metrics, NetCashFlow, Select, Spending } from './finance-visuals.jsx';
import { SavingsGoals } from './savings-goals.jsx';
import { ClearSampleDialog, TransactionDialog, Transactions } from './transactions.jsx';
import { cumulativeNetCashFlow, request, totalByType, totalsForPeriod } from './tracker.js';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { id: 'spending', label: 'Spending', icon: BarChart3 },
  { id: 'savings-goals', label: 'Savings goals', icon: Target },
  { id: 'categories', label: 'Categories', icon: Tags },
];
const pageCopy = {
  overview: ['Welcome to Folio.', 'Here’s what’s happening with your money.'],
  transactions: ['Transactions', 'Add, find, and manage your income and expenses.'],
  expenses: ['Expenses', 'View, edit, and delete your expense records.'],
  spending: ['Spending', 'See where your money went by category.'],
  categories: ['Categories', 'The categories available when you record income and expenses. Add, rename or delete your own to fit how you organise your money.'],
};

function currentView() {
  const hash = window.location.hash.slice(1);
  return navigation.some(({ id }) => id === hash) ? hash : 'overview';
}

function Sidebar({ view, hasSample, onClear }) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#overview" aria-label="Folio home"><span className="brand-icon"><TrendingUp size={23} strokeWidth={2.6} aria-hidden="true" /></span><span>Folio<span className="brand-period">.</span></span></a>
      <nav aria-label="Main navigation">
        <p className="nav-title">Workspace</p>
        {navigation.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#${id}`} className={view === id ? 'nav-link active' : 'nav-link'} aria-current={view === id ? 'page' : undefined}>
            <Icon size={19} aria-hidden="true" />{label}
          </a>
        ))}
      </nav>
      <div className="sidebar-bottom">
        {hasSample && <div className="sample-card"><Beaker size={19} aria-hidden="true" /><strong>Sample data</strong><p>Explore with example transactions.</p><button type="button" className="sample-action" onClick={onClear}>Clear sample data</button></div>}
        <div className="workspace-card"><span className="workspace-icon"><LockKeyhole size={17} aria-hidden="true" /></span><div><strong>Personal workspace</strong><small>Data saved locally</small></div></div>
      </div>
    </aside>
  );
}

export default function App() {
  const [view, setView] = useState(currentView);
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [expenseReloadToken, setExpenseReloadToken] = useState(0);
  const heading = useRef(null);
  const main = useRef(null);
  const [title, subtitle] = pageCopy[view] ?? [];
  const today = new Date();

  useEffect(() => {
    function onHashChange() {
      setView(currentView());
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.title = `${navigation.find(({ id }) => id === view).label} | Folio`;
    if (window.location.hash) heading.current.focus();
  }, [view]);

  useEffect(() => {
    const controller = new AbortController();
    request('/transactions', { signal: controller.signal }).then(setData).catch(() => {
      if (!controller.signal.aborted) setLoadError('The tracker could not load your transactions. Check that the backend is running and try again.');
    });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timeout);
  }, [notice]);

  const openAdd = () => setModal({ kind: 'transaction' });
  const openAddExpense = () => setModal({ kind: 'expense' });
  const openEditExpense = (expense) => setModal({ kind: 'edit-expense', expense });
  const openDeleteExpense = (expense) => setModal({ kind: 'delete-expense', expense });
  const openEdit = (item) => setModal({ kind: 'transaction', transaction: item });
  const closeModal = () => setModal(null);

  async function save(fields, id) {
    const saved = await request(id ? `/transactions/${id}` : '/transactions', { method: id ? 'PUT' : 'POST', body: fields });
    setData((previous) => ({
      ...previous,
      transactions: (id ? previous.transactions.map((item) => item.id === id ? saved : item) : [saved, ...previous.transactions])
        .sort((a, b) => b.date.localeCompare(a.date)),
    }));
    closeModal();
    setNotice(id ? 'Transaction updated.' : 'Transaction added.');
  }

  function mergeExpenseIntoData(expense, id) {
    setData((previous) => ({
      ...previous,
      transactions: (
        id
          ? previous.transactions.map((item) => (item.id === id ? expense : item))
          : [expense, ...previous.transactions]
      ).sort((a, b) => b.date.localeCompare(a.date)),
    }));
  }

  async function saveExpense(fields) {
    const saved = await request('/expenses', { method: 'POST', body: fields });
    mergeExpenseIntoData(saved);
    setExpenseReloadToken((token) => token + 1);
    closeModal();
    setNotice('Expense added.');
  }

  async function saveExpenseUpdate(fields, id) {
    const saved = await request(`/expenses/${id}`, { method: 'PUT', body: fields });
    mergeExpenseIntoData(saved, id);
    setExpenseReloadToken((token) => token + 1);
    closeModal();
    setNotice('Expense updated.');
  }

  async function deleteExpense(id) {
    await request(`/expenses/${id}`, { method: 'DELETE' });
    setData((previous) => ({
      ...previous,
      transactions: previous.transactions.filter((item) => item.id !== id),
    }));
    setExpenseReloadToken((token) => token + 1);
    closeModal();
    setNotice('Expense deleted.');
  }

  // A new category is added to the recording forms straight away, without reloading.
  function addCategoryToData({ name, type }) {
    setData((previous) => ({ ...previous, categories: { ...previous.categories, [type]: [...previous.categories[type], name] } }));
    setNotice(`Category "${name}" added.`);
  }

  // A renamed category shows its new name in the recording forms and on every record that uses it.
  function renameCategoryInData(category, renamed) {
    const { type } = category;
    const rename = (name) => (name === category.name ? renamed.name : name);
    setData((previous) => ({
      ...previous,
      categories: { ...previous.categories, [type]: previous.categories[type].map(rename) },
      transactions: previous.transactions.map((item) => (item.type === type ? { ...item, category: rename(item.category) } : item)),
    }));
    setNotice(`Category "${category.name}" renamed to "${renamed.name}".`);
  }

  function removeCategoryFromData({ name, type }) {
    setData((previous) => ({ ...previous, categories: { ...previous.categories, [type]: previous.categories[type].filter((item) => item !== name) } }));
    setNotice(`Category "${name}" deleted.`);
  }

  async function remove(id) {
    await request(`/transactions/${id}`, { method: 'DELETE' });
    setData((previous) => ({ ...previous, transactions: previous.transactions.filter((item) => item.id !== id) }));
    closeModal();
    setNotice('Transaction deleted.');
  }

  async function clearSample() {
    await request('/sample-transactions', { method: 'DELETE' });
    setData((previous) => ({ ...previous, transactions: previous.transactions.filter((item) => !item.sample) }));
    closeModal();
    requestAnimationFrame(() => heading.current?.focus());
    setNotice('Sample data cleared.');
  }

  const transactions = data?.transactions ?? [];
  const hasSample = transactions.some(({ sample }) => sample);
  const allTime = totalByType(transactions);
  const { current, totals, priorTotals } = totalsForPeriod(transactions, today, days);
  const showExpenseActions = view === 'overview' || view === 'transactions' || view === 'expenses';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); main.current.focus(); }}>Skip to content</a>
      <Sidebar view={view} hasSample={hasSample} onClear={() => setModal({ kind: 'sample' })} />
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>{navigation.find(({ id }) => id === view).label}</strong></div>
          <div className="currency-label" aria-label="Currency US dollars"><CircleDollarSign size={17} aria-hidden="true" />USD</div>
        </header>
        <main id="main-content" ref={main} tabIndex={-1} className="main-content">
          {view === 'savings-goals' ? <SavingsGoals headingRef={heading} onNotice={setNotice} /> : <header className="page-heading">
            <div><h1 ref={heading} tabIndex={-1}>{title}</h1><p>{subtitle}</p></div>
            <div className="page-actions">
              {view !== 'transactions' && view !== 'expenses' && view !== 'categories' && (
                <Select icon={CalendarDays} aria-label="Summary time range" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                  <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 365 days</option>
                </Select>
              )}
              {showExpenseActions && (
                <button className="button button-secondary" type="button" onClick={openAddExpense} disabled={!data}><Plus size={19} aria-hidden="true" />Add Expense</button>
              )}
              <button className="button button-primary" type="button" onClick={openAdd} disabled={!data}><Plus size={19} aria-hidden="true" />Add transaction</button>
            </div>
          </header>}

          {view !== 'savings-goals' && !data && (loadError ? <section className="panel load-panel"><p role="alert">{loadError}</p><button type="button" className="button button-secondary" onClick={() => { setLoadError(''); setLoadAttempt((attempt) => attempt + 1); }}>Try again</button></section> : <section className="panel load-panel" role="status">Loading your transactions…</section>)}
          {data && view === 'overview' && (
            <>
              <Metrics balance={allTime.income - allTime.expense} totals={totals} priorTotals={priorTotals} />
              <div className="overview-charts">
                <NetCashFlow key={days} totals={totals} history={cumulativeNetCashFlow(current, today, days)} today={today} />
                <Spending transactions={current} days={days} />
              </div>
              <Transactions transactions={transactions} recent onAdd={openAdd} onEdit={openEdit} />
            </>
          )}
          {data && view === 'transactions' && <Transactions transactions={transactions} onAdd={openAdd} onEdit={openEdit} />}
          {data && view === 'expenses' && (
            <ExpensesList
              reloadToken={expenseReloadToken}
              onAdd={openAddExpense}
              onEdit={openEditExpense}
              onDelete={openDeleteExpense}
            />
          )}
          {data && view === 'spending' && <Spending transactions={current} days={days} detailed />}
          {data && view === 'categories' && (
            <CategoriesList
              transactions={transactions}
              onCategoryAdded={addCategoryToData}
              onCategoryRenamed={renameCategoryInData}
              onCategoryDeleted={removeCategoryFromData}
            />
          )}
          {hasSample && <button type="button" className="button button-secondary mobile-sample" onClick={() => setModal({ kind: 'sample' })}><Beaker size={16} aria-hidden="true" />Clear sample data</button>}
        </main>
      </div>

      {modal?.kind === 'transaction' && <TransactionDialog transaction={modal.transaction} categories={data.categories} onClose={closeModal} onSave={save} onDelete={remove} />}
      {modal?.kind === 'expense' && <AddExpenseDialog categories={data.categories.expense} onClose={closeModal} onSave={saveExpense} />}
      {modal?.kind === 'edit-expense' && <EditExpenseDialog expense={modal.expense} categories={data.categories.expense} onClose={closeModal} onSave={saveExpenseUpdate} />}
      {modal?.kind === 'delete-expense' && <DeleteExpenseDialog expense={modal.expense} onClose={closeModal} onDelete={deleteExpense} />}
      {modal?.kind === 'sample' && <ClearSampleDialog onClose={closeModal} onClear={clearSample} />}
      <div role="status" className={notice ? 'notice' : 'sr-only'}>{notice}</div>
    </div>
  );
}
