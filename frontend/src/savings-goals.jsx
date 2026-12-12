import { CalendarDays, Check, Plus, Target } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from './dialog.jsx';
import { displayDate, money, parseAmountToCents, request } from './tracker.js';

const goalsPath = '/savings-goals';
const contributionDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const goalTitleId = (id) => `savings-goal-${id}`;

function GoalCard({ goal, onAddMoney }) {
  return (
    <article className="panel goal-card" aria-labelledby={goalTitleId(goal.id)}>
      <header className="goal-card-header">
        <span className="goal-icon"><Target size={21} aria-hidden="true" /></span>
        {goal.completed && <span className="goal-completed"><Check size={15} aria-hidden="true" />Completed</span>}
      </header>
      <h2 id={goalTitleId(goal.id)} tabIndex={-1}>{goal.name}</h2>
      <p className="goal-date">
        <CalendarDays size={15} aria-hidden="true" />
        {goal.targetDate ? <>Target date <time dateTime={goal.targetDate}>{displayDate(goal.targetDate)}</time></> : 'No target date'}
      </p>
      <dl className="goal-amounts">
        <div className="goal-saved"><dt>Saved</dt><dd>{money(goal.savedCents)}</dd></div>
        <div><dt>Target</dt><dd>{money(goal.targetCents)}</dd></div>
        <div><dt>Remaining</dt><dd>{money(goal.remainingCents)}</dd></div>
      </dl>
      <div className="goal-progress">
        <div aria-hidden="true"><span>Progress</span><strong>{goal.progressPercent}%</strong></div>
        <progress
          aria-label={`${goal.name} progress`}
          aria-valuetext={`${goal.progressPercent}% saved`}
          max={goal.targetCents}
          value={Math.min(goal.savedCents, goal.targetCents)}
        />
      </div>
      <div className="goal-actions">
        <button type="button" className="button button-secondary" aria-label={`Add money to ${goal.name}`} onClick={() => onAddMoney(goal)}>
          <Plus size={17} aria-hidden="true" />Add money
        </button>
      </div>
      {goal.contributions.length > 0 && (
        <details className="goal-history">
          <summary>Contribution history</summary>
          <ul>
            {goal.contributions.map(({ id, amountCents, recordedAt }) => (
              <li key={id}>
                <time dateTime={recordedAt}>{contributionDate.format(new Date(recordedAt))}</time>
                <strong>+{money(amountCents)}</strong>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function GoalDialog({ goal, onSave, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submission = useRef(null);
  const action = goal ? 'Add money' : 'Create goal';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const amountCents = parseAmountToCents(form.get('amount'));
    const name = String(form.get('name') ?? '').trim();

    if (!goal && (!name || name.length > 100)) {
      setError('Enter a goal name between 1 and 100 characters.');
      return;
    }
    if (!(amountCents >= 1 && amountCents <= 10_000_000_000)) {
      setError('Enter an amount between $0.01 and $100,000,000.00 with up to two decimal places.');
      return;
    }

    const fields = goal
      ? { amountCents }
      : { name, targetCents: amountCents, targetDate: form.get('targetDate') || null };
    const payload = JSON.stringify(fields);
    if (submission.current?.payload !== payload) {
      submission.current = { payload, id: crypto.randomUUID() };
    }

    setBusy(true);
    setError('');
    try {
      await onSave({ ...fields, id: submission.current.id });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={goal ? action : 'Create savings goal'} onClose={onClose} busy={busy}>
      {goal && <p className="goal-dialog-description">Add a contribution to <strong>{goal.name}</strong>.</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {!goal && <label className="field">Goal name<input name="name" placeholder="e.g. Emergency fund" required maxLength={100} autoFocus /></label>}
          <label className="field">{goal ? 'Contribution amount (USD)' : 'Target amount (USD)'}
            <input name="amount" inputMode="decimal" placeholder="0.00" required autoFocus={Boolean(goal)} />
          </label>
          {!goal && <label className="field">Target date (optional)<input type="date" name="targetDate" /></label>}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : action}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function SavingsGoals({ headingRef, onNotice }) {
  const [goals, setGoals] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    request(goalsPath, { signal: controller.signal })
      .then((data) => setGoals(data.goals))
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);

  const openCreate = () => setDialog({ goal: null });
  const closeDialog = () => setDialog(null);

  async function save(fields) {
    const goal = dialog.goal;
    const path = goal ? `${goalsPath}/${goal.id}/contributions` : goalsPath;
    const saved = await request(path, { method: 'POST', body: fields });

    setGoals((previous) => goal
      ? previous.map((item) => item.id === saved.id ? saved : item)
      : [saved, ...previous.filter((item) => item.id !== saved.id)]);
    closeDialog();

    if (!goal) {
      onNotice('Savings goal created.');
      requestAnimationFrame(() => document.getElementById(goalTitleId(saved.id))?.focus());
    } else if (!goal.completed && saved.completed) {
      onNotice(`${saved.name} is complete. You saved ${money(saved.savedCents)}.`);
    } else {
      onNotice(`Contribution recorded. You’ve saved ${money(saved.savedCents)} toward ${saved.name}.`);
    }
  }

  return (
    <>
      <header className="page-heading">
        <div><h1 ref={headingRef} tabIndex={-1}>Savings goals</h1><p>Set a target, add money, and see how close you are.</p></div>
        {goals?.length > 0 && <button type="button" className="button button-primary" onClick={openCreate}><Plus size={19} aria-hidden="true" />Create goal</button>}
      </header>
      {goals === null && (loadFailed ? (
        <section className="panel load-panel">
          <p role="alert">The tracker could not load your savings goals.</p>
          <button type="button" className="button button-secondary" onClick={() => { setLoadFailed(false); setAttempt((previous) => previous + 1); }}>Try again</button>
        </section>
      ) : <section className="panel load-panel" role="status">Loading your savings goals…</section>)}
      {goals?.length === 0 && (
        <section className="panel empty-state goals-empty" aria-labelledby="goals-empty-title">
          <span className="goal-icon"><Target size={27} aria-hidden="true" /></span>
          <h2 id="goals-empty-title">No savings goals yet</h2>
          <p>Create a goal to start saving for something important to you.</p>
          <button type="button" className="button button-primary" onClick={openCreate}><Plus size={17} aria-hidden="true" />Create goal</button>
        </section>
      )}
      {goals?.length > 0 && (
        <div className="goals-grid">
          {goals.map((goal) => <GoalCard key={goal.id} goal={goal} onAddMoney={(selected) => setDialog({ goal: selected })} />)}
        </div>
      )}
      {dialog && <GoalDialog goal={dialog.goal} onSave={save} onClose={closeDialog} />}
    </>
  );
}
