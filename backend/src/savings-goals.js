import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { isCalendarDate, isValidAmount } from './validation.js';

function entryId(id) {
  if (id === undefined) return randomUUID();
  return typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) ? id : null;
}

function summarize(goal) {
  const savedCents = goal.contributions.reduce((total, contribution) => total + contribution.amountCents, 0);
  const remainingCents = Math.max(0, goal.targetCents - savedCents);

  return {
    ...goal,
    savedCents,
    remainingCents,
    completed: remainingCents === 0,
    progressPercent: Math.min(100, Math.floor(savedCents / goal.targetCents * 100)),
  };
}

export function createSavingsGoalsRouter({ read, write }) {
  const router = Router();

  router.get('/', (_request, response) => {
    response.json({ goals: read().map(summarize) });
  });

  router.post('/', (request, response) => {
    const { id, name, targetCents, targetDate = null } = request.body ?? {};
    const goalName = typeof name === 'string' ? name.trim() : '';

    if (!goalName || goalName.length > 100) {
      return response.status(400).json({ message: 'Enter a goal name between 1 and 100 characters.' });
    }
    if (!isValidAmount(targetCents)) {
      return response.status(400).json({ message: 'Enter a target amount between $0.01 and $100,000,000.00.' });
    }
    if (targetDate !== null && !isCalendarDate(targetDate)) {
      return response.status(400).json({ message: 'Enter a valid target date or leave it blank.' });
    }

    const goalId = entryId(id);
    if (!goalId) return response.status(400).json({ message: 'The goal ID is invalid.' });

    const goals = read();
    const existing = goals.find((goal) => goal.id === goalId);
    if (existing) {
      if (existing.name !== goalName || existing.targetCents !== targetCents || existing.targetDate !== targetDate) {
        return response.status(409).json({ message: 'A different goal already uses this ID.' });
      }
      return response.json(summarize(existing));
    }

    const goal = { id: goalId, name: goalName, targetCents, targetDate, contributions: [] };
    write([goal, ...goals]);
    response.status(201).json(summarize(goal));
  });

  router.post('/:id/contributions', (request, response) => {
    const { id, amountCents } = request.body ?? {};
    if (!isValidAmount(amountCents)) {
      return response.status(400).json({ message: 'Enter a contribution between $0.01 and $100,000,000.00.' });
    }

    const contributionId = entryId(id);
    if (!contributionId) return response.status(400).json({ message: 'The contribution ID is invalid.' });

    const goals = read();
    const index = goals.findIndex(({ id }) => id === request.params.id);
    if (index === -1) return response.status(404).json({ message: 'This savings goal could not be found.' });

    const goal = goals[index];
    const existing = goal.contributions.find((item) => item.id === contributionId);
    if (existing) {
      if (existing.amountCents !== amountCents) {
        return response.status(409).json({ message: 'A different contribution already uses this ID.' });
      }
      return response.json(summarize(goal));
    }

    const contribution = { id: contributionId, amountCents, recordedAt: new Date().toISOString() };
    const updated = { ...goal, contributions: [contribution, ...goal.contributions] };
    const summary = summarize(updated);
    if (!Number.isSafeInteger(summary.savedCents)) {
      return response.status(400).json({ message: 'This contribution would exceed the supported savings balance.' });
    }
    goals[index] = updated;
    write(goals);
    response.status(201).json(summary);
  });

  return router;
}
