import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronDown, PieChart, Wallet } from 'lucide-react';
import { useState } from 'react';
import { compactMoney, money, monthlyCashFlow, spendingByCategory } from './tracker.js';

export function Select({ icon: Icon, children, ...props }) {
  return (
    <span className={`select-wrap${Icon ? ' with-icon' : ''}`}>
      {Icon && <Icon className="select-icon" size={16} aria-hidden="true" />}
      <select {...props}>{children}</select>
      <ChevronDown className="select-chevron" size={15} aria-hidden="true" />
    </span>
  );
}

function Change({ value, prior, type }) {
  if (!prior) return <span className="metric-note">No activity in the prior period</span>;
  const difference = (value - prior) / prior;
  const percentage = new Intl.NumberFormat('en-US', {
    style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1,
  }).format(difference);
  const trend = difference === 0 ? 'neutral' : (difference > 0) === (type === 'income') ? 'positive' : 'negative';

  return (
    <div className="metric-comparison">
      <span className={`trend trend-${trend}`}>{percentage}</span>
      <span className="metric-note">vs. prior period</span>
    </div>
  );
}

export function Metrics({ balance, totals, priorTotals }) {
  return (
    <section className="metrics" aria-label="Balance and totals">
      <article className="metric metric-balance">
        <div className="metric-top"><h2>Net balance</h2><span className="metric-icon"><Wallet size={20} /></span></div>
        <p className="metric-amount">{money(balance)}</p>
        <span className="metric-note">Across all transactions</span>
      </article>
      <article className="metric">
        <div className="metric-top"><h2>Income</h2><span className="metric-icon metric-income"><ArrowDownLeft size={22} /></span></div>
        <p className="metric-amount">{money(totals.income)}</p>
        <Change value={totals.income} prior={priorTotals.income} type="income" />
      </article>
      <article className="metric">
        <div className="metric-top"><h2>Expenses</h2><span className="metric-icon metric-expenses"><ArrowUpRight size={22} /></span></div>
        <p className="metric-amount">{money(totals.expense)}</p>
        <Change value={totals.expense} prior={priorTotals.expense} type="expense" />
      </article>
    </section>
  );
}

function axisStep(peak) {
  if (!peak) return 100_000;
  const target = peak / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const multiplier = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= target);
  return Math.max(1, Math.ceil(multiplier * magnitude));
}

export function CashFlow({ transactions, today }) {
  const [months, setMonths] = useState(6);
  const values = monthlyCashFlow(transactions, today, months);
  const step = axisStep(Math.max(...values.flatMap(({ income, expense }) => [income, expense])));
  const ticks = [4, 3, 2, 1, 0].map((value) => value * step);

  return (
    <section className="panel cash-panel" aria-labelledby="cash-flow-title">
      <div className="panel-header">
        <div><h2 id="cash-flow-title">Cash flow</h2><p>Income and expenses by month</p></div>
        <Select aria-label="Cash flow time range" value={months} onChange={(event) => setMonths(Number(event.target.value))}>
          <option value="6">Last 6 months</option>
          <option value="3">Last 3 months</option>
        </Select>
      </div>
      <figure className="cash-figure">
        <div className="chart-legend" aria-hidden="true"><span><i />Income</span><span><i />Expenses</span></div>
        <div className="cash-chart" aria-hidden="true">
          <div className="chart-axis">{ticks.map((value) => <span key={value}>{compactMoney(value)}</span>)}</div>
          <div className="chart-plot">
            <div className="chart-grid">{ticks.map((value) => <i key={value} />)}</div>
            <div className="chart-values" style={{ '--months': values.length }}>
              {values.map(({ key, label, income, expense }) => (
                <div className="chart-month" key={key}>
                  <div className="chart-bars">
                    <span className="bar bar-income" style={{ height: `${income / ticks[0] * 100}%` }} title={`${label} income ${money(income)}`} />
                    <span className="bar bar-expense" style={{ height: `${expense / ticks[0] * 100}%` }} title={`${label} expenses ${money(expense)}`} />
                  </div>
                  <span className="chart-month-label">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <table className="sr-only">
          <caption>Monthly cash flow</caption>
          <thead><tr><th>Month</th><th>Income</th><th>Expenses</th></tr></thead>
          <tbody>{values.map(({ key, income, expense }) => <tr key={key}><th scope="row">{key}</th><td>{money(income)}</td><td>{money(expense)}</td></tr>)}</tbody>
        </table>
      </figure>
    </section>
  );
}

const categoryColors = ['#267951', '#62a88a', '#a1c77d', '#d79d51', '#8187bd', '#c27d93', '#769faf', '#9a9b83'];

export function Spending({ transactions, days, detailed = false }) {
  const categories = spendingByCategory(transactions);
  const total = categories.reduce((sum, { amount }) => sum + amount, 0);
  const visible = detailed || categories.length <= 5 ? categories : [
    ...categories.slice(0, 4),
    { category: 'Other categories', amount: categories.slice(4).reduce((sum, { amount }) => sum + amount, 0) },
  ];
  let progress = 0;
  const slices = visible.map(({ amount, category }, index) => {
    const percent = amount / total * 100;
    const from = progress;
    progress += percent;
    return { amount, category, from, to: progress, percent, color: categoryColors[index] };
  });
  const gradient = slices.map(({ color, from, to }) => `${color} ${from}% ${to}%`).join(', ');
  const ring = slices.length === 1 ? slices[0].color : `conic-gradient(${gradient})`;

  return (
    <section className={`panel spending-panel${detailed ? ' spending-detailed' : ''}`} aria-labelledby="spending-title">
      <div className="panel-header">
        <div><h2 id="spending-title">Spending breakdown</h2><p>Expenses in the last {days} days</p></div>
        <span className="panel-icon"><PieChart size={19} aria-hidden="true" /></span>
      </div>
      {total > 0 ? (
        <div className="spending-content">
          <div className="donut" style={{ background: ring }}>
            <div className="donut-center"><span>Total spent</span><strong title={money(total)}>{detailed ? money(total) : compactMoney(total)}</strong></div>
          </div>
          <ul className="categories">
            {slices.map(({ category, amount, color, percent }) => (
              <li key={category}>
                <span><i style={{ background: color }} aria-hidden="true" />{category}</span>
                {detailed && <span className="category-percent">{Math.round(percent)}%</span>}
                <strong>{money(amount)}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : <div className="empty-state"><BarChart3 size={25} /><strong>No expenses in this period</strong><p>Your spending by category will appear here.</p></div>}
    </section>
  );
}
