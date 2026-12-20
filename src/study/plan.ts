import { chooseStrategy, DAY, type Mastery } from "./learning.js";
import type { StudyCourse } from "./store.js";

export function studyItems(courses: StudyCourse[], now: number, assessmentId?: string) {
  const items = [];
  for (const course of courses) {
    for (const skill of course.skills) {
      const targets = course.assessments.filter(target =>
        target.skillIds.includes(skill.id) && (!assessmentId || target.id === assessmentId),
      );
      if (assessmentId && !targets.length) continue;
      const assessment = targets.filter(target => target.dueAt && Date.parse(target.dueAt) >= now)
        .sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
      const daysUntilExam = assessment ? (Date.parse(assessment.dueAt!) - now) / DAY : undefined;
      const due = Boolean(skill.nextReview && Date.parse(skill.nextReview) <= now);
      items.push({
        courseId: course.courseId, course: course.name, skill, assessment, due, daysUntilExam,
        strategy: chooseStrategy(skill, now, daysUntilExam),
      });
    }
  }
  return items;
}

export function studyPlan(courses: StudyCourse[], now: number, minutes: number, assessmentId?: string) {
  const items = studyItems(courses, now, assessmentId).filter(item =>
    item.due || item.skill.masteryLevel < 5 || (item.daysUntilExam ?? Infinity) <= 3,
  );
  const priority = (item: typeof items[number]) =>
    2 * (5 - item.skill.masteryLevel) + (item.due ? 4 : 0) + Math.max(0, 7 - (item.daysUntilExam ?? Infinity));
  items.sort((a, b) => priority(b) - priority(a));
  const plan = [];
  let remaining = minutes;
  for (const item of items) {
    if (remaining < 5) break;
    const duration = Math.min(remaining, item.strategy === "exam-simulation" ? 20 : 10);
    plan.push({ ...item, minutes: duration });
    remaining -= duration;
  }
  return { minutes, plannedMinutes: minutes - remaining, plan, unplannedSkills: items.length - plan.length };
}

export function learningSummary(skills: Mastery[], now: number) {
  let mastered = 0;
  let assessed = 0;
  let due = 0;
  let independentAttempts = 0;
  let correctAttempts = 0;
  for (const skill of skills) {
    if (skill.masteryLevel === 5) mastered++;
    if (skill.totalAttempts) assessed++;
    if (skill.nextReview && Date.parse(skill.nextReview) <= now) due++;
    independentAttempts += skill.independentAttempts;
    correctAttempts += skill.correctAttempts;
  }
  return {
    mapped: skills.length, mastered, assessed, due, independentAttempts, correctAttempts,
    independentAccuracy: independentAttempts ? correctAttempts / independentAttempts : null,
  };
}
