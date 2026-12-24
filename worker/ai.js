import { budgetOf } from './budget.js';

// The project's AI allowance for today (see budget.js). If it cannot be asked, nothing is spent.
export async function spend(env, ctx, neurons) {
  try {
    return await budgetOf(env, ctx).spend(neurons);
  } catch (error) {
    console.error('budget unreachable', String(error?.message ?? error));
    return false;
  }
}
