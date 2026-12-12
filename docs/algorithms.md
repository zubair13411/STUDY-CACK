# Deterministic Intelligence Engine

STUDY CAKE uses zero external AI APIs or LLMs. All recommendations come from pure deterministic TypeScript functions in `packages/core/src/engine/`:

1. **Adaptive Task Scheduling** (`scheduling.ts`): Computes urgency scores from priority weight and deadline proximity, proposing non-destructive moves for overloaded days or rest days.
2. **Workload Capacity Analysis** (`workload.ts`): Calculates daily/weekly planned minutes vs. capacity, overdue items, and consecutive demanding days (`>= 85%` capacity).
3. **Focus & Habit Consistency** (`consistency.ts`): Calculates session completion rates and gentle streaks (preserving yesterday's streak until today closes).
4. **Revision Interval Scheduling** (`revision.ts`): Advances topics across configurable intervals (default `[1, 3, 7, 14, 30]` days).
5. **Rule-Based Recommendations** (`recommendations.ts`): Produces plain-language explanations with user-approved actions.
