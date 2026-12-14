import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronDown, Minus, PieChart, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
import { compactMoney, dayKey, money, spendingByCategory } from './tracker.js';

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

function axisStep(span) {
  if (!span) return 100;
  const target = span / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const multiplier = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= target);
  return Math.max(1, Math.ceil(multiplier * magnitude));
}

const chartDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

export function NetCashFlow({ totals, history, today }) {
  const [activeDay, setActiveDay] = useState(null);
  const net = totals.income - totals.expense;
  const hasActivity = totals.income > 0 || totals.expense > 0;
  const lastDay = history.length - 1;
  const selected = activeDay ?? lastDay;
  const low = Math.min(...history);
  const high = Math.max(...history);
  const step = axisStep(high - low);
  const bottomTick = low === high ? -1 : Math.floor(low / step);
  const topTick = low === high ? 1 : Math.ceil(high / step);
  const ticks = Array.from({ length: topTick - bottomTick + 1 }, (_, index) => (topTick - index) * step);
  const x = (index) => 100 * index / lastDay;
  const y = (value) => 100 * (topTick - value / step) / (topTick - bottomTick);
  const baseline = y(0);
  const points = history.map((value, index) => `${x(index)},${y(value)}`).join(' ');
  const dateAt = (index) => chartDate.format(new Date(`${dayKey(today, index - lastDay)}T12:00:00`));
  const dateTicks = [1, Math.round(lastDay / 3), Math.round(2 * lastDay / 3), lastDay];
  const selectedDate = selected === 0 ? 'Start of period' : dateAt(selected);
  const selectedAmount = money(history[selected]);

  let tone = 'neutral';
  let Icon = Minus;
  let note = hasActivity ? 'Income equals expenses' : 'No activity in this period';
  if (net > 0) {
    tone = 'positive';
    Icon = TrendingUp;
    note = 'Income exceeds expenses';
  } else if (net < 0) {
    tone = 'negative';
    Icon = TrendingDown;
    note = 'Expenses exceed income';
  }

  function inspectPoint(event) {
    if (!hasActivity || event.pointerType !== 'mouse') return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (event.clientX - left) / width));
    setActiveDay(Math.round(position * lastDay));
  }

  return (
    <section className={`panel net-flow-panel net-flow-${tone}`} aria-labelledby="net-cash-flow-title">
      <div className="panel-header">
        <div><h2 id="net-cash-flow-title">Net cash flow</h2><p>Cumulative income minus expenses</p></div>
      </div>
      <div className="net-flow-summary">
        <p>{money(net)}</p>
        <span><Icon size={16} aria-hidden="true" />{note}</span>
      </div>
      <figure className="net-flow-chart">
        <div className="net-flow-axis" aria-hidden="true">{ticks.map((value) => <span key={value}>{compactMoney(value)}</span>)}</div>
        <div className="net-flow-series">
          <div
            className="net-flow-plot"
            onPointerMove={inspectPoint}
            onPointerLeave={(event) => {
              if (!event.currentTarget.contains(document.activeElement)) setActiveDay(null);
            }}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Cumulative net cash flow for the selected period">
              {ticks.map((value) => (
                <line key={value} x1="0" x2="100" y1={y(value)} y2={y(value)} className={value === 0 ? 'net-flow-zero' : 'net-flow-grid'} vectorEffect="non-scaling-stroke" />
              ))}
              <polygon points={`0,${baseline} ${points} 100,${baseline}`} fill="currentColor" fillOpacity=".09" />
              <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {activeDay !== null && <line x1={x(selected)} x2={x(selected)} y1="0" y2="100" className="net-flow-guide" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span className="net-flow-marker" style={{ left: `${x(selected)}%`, top: `${y(history[selected])}%` }} aria-hidden="true" />
            {hasActivity && (
              <input
                className="net-flow-scrubber"
                type="range"
                min="0"
                max={lastDay}
                value={selected}
                aria-label="Inspect net cash flow by day"
                aria-valuetext={`${selectedDate}, ${selectedAmount}`}
                onFocus={() => setActiveDay(selected)}
                onBlur={() => setActiveDay(null)}
                onChange={(event) => setActiveDay(Number(event.target.value))}
              />
            )}
            {activeDay !== null && (
              <div className="net-flow-tooltip" style={{ '--point-x': `${x(selected)}%` }} aria-hidden="true">
                <span>{selectedDate}</span><strong>{selectedAmount}</strong>
              </div>
            )}
          </div>
          <div className="net-flow-dates" aria-hidden="true">{dateTicks.map((index) => <span key={index}>{dateAt(index)}</span>)}</div>
        </div>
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
