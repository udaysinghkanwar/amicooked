export const DAY = 86_400_000;

export const skillKinds = ["conceptual", "procedural", "recall"] as const;
export const strategies = [
  "diagnostic-assessment", "direct-instruction", "worked-examples", "active-recall",
  "socratic-tutor", "feynman-technique", "spaced-repetition", "exam-simulation",
] as const;

export type Strategy = typeof strategies[number];

export interface Skill {
  id: string;
  name: string;
  objective: string;
  kind: typeof skillKinds[number];
  sources: { topicId: number; location?: string }[];
}

export interface Assessment {
  id: string;
  title: string;
  dueAt?: string;
  calendarEventId?: number;
  eventEnd?: boolean;
  coverage: "confirmed" | "inferred";
  source?: string;
}

export interface Attempt {
  question: string;
  correct: boolean;
  hints: number;
  unfamiliar: boolean;
  misconceptions: string[];
  at: number;
}

export function summarize(skill: Skill, attempts: Attempt[]) {
  let masteryLevel = 0;
  let streak = 0;
  let transfers = 0;
  let independentAttempts = 0;
  let correctAttempts = 0;
  const misconceptions = new Map<string, string>();

  for (const attempt of attempts) {
    if (attempt.hints === 0) independentAttempts++;
    if (attempt.correct && attempt.hints === 0) {
      correctAttempts++;
      streak++;
      if (attempt.unfamiliar) transfers++;
      const ceiling = transfers >= 2 ? 5 : transfers === 1 ? 4 : 3;
      masteryLevel = Math.min(streak, ceiling);
    } else {
      masteryLevel = Math.min(2, Math.max(0, masteryLevel - (attempt.correct ? 0 : 1)));
      streak = masteryLevel;
      transfers = 0;
    }
    for (const misconception of attempt.misconceptions) {
      misconceptions.set(misconception.toLowerCase(), misconception);
    }
  }

  const last = attempts.at(-1);
  const intervals = [1, 1, 2, 4, 7, 14];
  return {
    ...skill, masteryLevel, independentAttempts, correctAttempts,
    totalAttempts: attempts.length,
    misconceptions: [...misconceptions.values()].slice(-10),
    lastReviewed: last ? new Date(last.at).toISOString() : null,
    nextReview: last ? new Date(last.at + intervals[masteryLevel] * DAY).toISOString() : null,
  };
}

export type Mastery = ReturnType<typeof summarize>;

export function chooseStrategy(skill: Mastery, now: number, daysUntilExam?: number): Strategy {
  if (!skill.totalAttempts) return "diagnostic-assessment";
  if (skill.masteryLevel >= 2 && daysUntilExam !== undefined && daysUntilExam >= 0 && daysUntilExam <= 3) {
    return "exam-simulation";
  }
  if (skill.masteryLevel >= 2 && skill.nextReview && Date.parse(skill.nextReview) <= now) return "spaced-repetition";
  if (skill.kind === "recall") return "active-recall";
  if (skill.masteryLevel === 0) return "direct-instruction";
  if (skill.kind === "procedural" && skill.masteryLevel <= 3) return "worked-examples";
  if (skill.masteryLevel >= 4) return "feynman-technique";
  return "socratic-tutor";
}
