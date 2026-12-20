import { z } from "zod";
import { client } from "../client.js";
import { courseParams, listCourses, resolveCourse } from "../courseResolver.js";
import { SKILL_FILES } from "../skill.js";
import { DAY, skillKinds, strategies } from "../study/learning.js";
import { learningSummary, studyItems, studyPlan } from "../study/plan.js";
import { withStudy, type StudyCourse } from "../study/store.js";
import { marshalAnnouncements, marshalToc, stripHtml, type RawAnnouncement, type RawCalendarEvent, type RawTocModule } from "../utils/marshal.js";
import { json, type Tool } from "./types.js";

const guide = "references/adaptive-study.md";
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);
const skill = z.object({
  id: slug.describe("Stable slug; reuse the existing ID for the same concept across conversations"),
  name: z.string().trim().min(1).max(160),
  objective: z.string().trim().min(1).max(600),
  kind: z.enum(skillKinds),
  sources: z.array(z.object({ topicId: z.number().int().positive(), location: z.string().max(200).optional() })).min(1).max(15),
});
const assessment = z.object({
  id: slug,
  title: z.string().trim().min(1).max(160),
  calendarEventId: z.number().int().positive().optional().describe("Brightspace calendar event ID from start_study_session"),
  eventEnd: z.boolean().optional().describe("Use the linked event end for an assessment deadline, or omit for the event start"),
  dueAt: z.iso.datetime({ offset: true }).optional().describe("Actual exam start or assessment deadline, when known"),
  coverage: z.enum(["confirmed", "inferred"]),
  source: z.string().trim().min(1).max(500).optional().describe("Brightspace citation or student-provided scope"),
});
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

async function courseContext(args: { course?: string; orgUnitId?: number }) {
  const courseId = await resolveCourse(args);
  const course = (await listCourses()).find(item => item.id === courseId);
  if (!course) throw new Error("This course is not in your accessible Brightspace enrollments.");
  return { courseId, name: course.name, code: course.code };
}

async function optionalCourse(args: { course?: string; orgUnitId?: number }) {
  if (args.course === undefined && args.orgUnitId === undefined) return undefined;
  return resolveCourse(args);
}

function body<T>(result: PromiseSettledResult<T>, source: string) {
  return result.status === "fulfilled" ? result.value : { unavailable: source };
}

async function courseCalendar(courseId: number, start: number, end: number) {
  const data = await client.getMyCalendarEvents(courseId, new Date(start).toISOString(), new Date(end).toISOString()) as {
    Objects: RawCalendarEvent[];
  };
  return data.Objects.map(event => ({
    id: event.CalendarEventId, title: event.Title, description: stripHtml(event.Description),
    startsAt: event.StartDateTime, endsAt: event.EndDateTime, url: event.CalendarEventViewUrl,
  }));
}

async function refreshStudyCalendar(courses: StudyCourse[], now: number) {
  return Promise.all(courses.map(async course => {
    try {
      const events = await courseCalendar(course.courseId, now, now + 180 * DAY);
      for (const target of course.assessments) {
        const event = events.find(entry => entry.id === target.calendarEventId);
        if (!event) continue;
        // Preserve whether the saved date came from the event start or end.
        const date = target.eventEnd ? event.endsAt : event.startsAt;
        if (Number.isFinite(Date.parse(date))) target.dueAt = date;
      }
      const upcoming = events.filter(event => {
        const starts = Date.parse(event.startsAt);
        return starts >= now && starts <= now + 30 * DAY;
      });
      upcoming.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      return { course: course.name, events: upcoming.slice(0, 15) };
    } catch {
      return { course: course.name, unavailable: "Brightspace calendar", note: "The study plan uses saved assessment dates." };
    }
  }));
}

export const STUDY_TOOLS: Tool[] = [
  {
    name: "start_study_session",
    description: "Start adaptive tutoring, exam prep, a mock exam, or course flashcards. Returns the Brightspace outline, announcements, calendar and saved mastery. Read the relevant source files before building the skill map or diagnostic.",
    schema: { ...courseParams, goal: z.string().trim().min(1).max(500), minutes: z.number().int().min(5).max(480).optional() },
    handler: async args => {
      const course = await courseContext(args);
      const now = Date.now();
      const [outline, announcements, calendar, saved] = await Promise.allSettled([
        client.getContentToc(course.courseId).then(value => marshalToc(value as { Modules: RawTocModule[] })),
        client.getNews(course.courseId).then(value => marshalAnnouncements(value as RawAnnouncement[]).slice(0, 25)),
        courseCalendar(course.courseId, now - 14 * DAY, now + 180 * DAY),
        withStudy(store => store.courses(course.courseId)[0] ?? null),
      ]);
      return json({
        course, goal: args.goal, minutes: args.minutes ?? null,
        outline: body(outline, "Brightspace course outline"), announcements: body(announcements, "Brightspace announcements"),
        calendar: body(calendar, "Brightspace calendar"), saved: body(saved, "Saved study progress"),
        instructions: SKILL_FILES[guide],
      });
    },
  },
  {
    name: "create_skill_map",
    description: "Save course objectives and cited Brightspace topic IDs after reading the source material. Reuse existing skill IDs to retain evidence. An optional assessment links its coverage and date to all skills in this call.",
    schema: { ...courseParams, skills: z.array(skill).min(1).max(100), assessment: assessment.optional() },
    annotations: write,
    handler: async args => {
      const course = await courseContext(args);
      const skills: z.infer<typeof skill>[] = args.skills;
      if (new Set(skills.map(item => item.id)).size !== skills.length) throw new Error("Skill IDs must be unique.");
      if (args.assessment?.coverage === "confirmed" && !args.assessment.source) {
        throw new Error("Confirmed assessment coverage requires a source.");
      }
      return withStudy(store => {
        store.saveMap(course, skills, args.assessment);
        return json(store.courses(course.courseId)[0]);
      });
    },
  },
  {
    name: "record_attempt",
    description: "Record one graded student response per skill and distinct question. Count hints, flag unfamiliar applications and cite misconceptions. Repeat calls for the same normalized question leave the original evidence intact.",
    schema: {
      ...courseParams, skillId: slug,
      question: z.string().trim().min(1).max(2000).describe("Stable question text given to the student, without numbering or answer"),
      correct: z.boolean(), hints: z.number().int().min(0).max(99),
      unfamiliar: z.boolean().describe("True only for a genuinely new application, not a rephrased example"),
      misconceptions: z.array(z.string().trim().min(1).max(250)).max(10).default([]),
    },
    annotations: write,
    handler: async args => {
      const courseId = await resolveCourse(args);
      const question = args.question.normalize("NFC").trim().replace(/\s+/g, " ");
      return withStudy(store => json(store.record(courseId, args.skillId, {
        question, correct: args.correct, hints: args.hints, unfamiliar: args.unfamiliar,
        misconceptions: args.misconceptions, at: Date.now(),
      })));
    },
  },
  {
    name: "get_mastery",
    description: "Show saved mastery from 0 to 5, independent accuracy, misconceptions and review dates across courses or for one course.",
    schema: courseParams,
    handler: async args => {
      const courseId = await optionalCourse(args);
      return withStudy(store => json(store.courses(courseId).map(course => ({
        ...course, analytics: learningSummary(course.skills, Date.now()),
      }))));
    },
  },
  {
    name: "get_learning_strategy",
    description: "Get versioned teaching instructions selected for a saved skill, or explicitly request a method for a student-requested activity.",
    schema: { ...courseParams, skillId: slug.optional(), assessmentId: slug.optional(), strategy: z.enum(strategies).optional() },
    handler: async args => {
      const strategyInstructions = (strategy: typeof strategies[number]) => SKILL_FILES[`strategies/${strategy}.md`];
      if (args.strategy && !args.skillId) return json({ strategy: args.strategy, instructions: strategyInstructions(args.strategy) });
      if (!args.skillId) throw new Error("Provide a course and skill ID, or an explicit strategy.");
      const courseId = await resolveCourse(args);
      return withStudy(store => {
        const item = studyItems(store.courses(courseId), Date.now(), args.assessmentId).find(entry => entry.skill.id === args.skillId);
        if (!item) throw new Error("Unknown skill for this course or assessment. Use get_mastery to see saved skills.");
        const strategy = args.strategy ?? item.strategy;
        return json({ ...item, strategy, instructions: strategyInstructions(strategy) });
      });
    },
  },
  {
    name: "get_due_reviews",
    description: "List skills due for spaced repetition today, oldest due review first. Omit the course to check every saved course.",
    schema: courseParams,
    handler: async args => {
      const courseId = await optionalCourse(args);
      return withStudy(store => json(studyItems(store.courses(courseId), Date.now())
        .filter(item => item.due)
        .sort((a, b) => Date.parse(a.skill.nextReview!) - Date.parse(b.skill.nextReview!))));
    },
  },
  {
    name: "get_study_plan",
    description: "Prioritize weak skills and due reviews against saved Brightspace assessment dates and available minutes. Omit the course for 'what should I study today?'",
    schema: { ...courseParams, assessmentId: slug.optional(), minutes: z.number().int().min(5).max(480).default(30) },
    handler: async args => {
      const courseId = await optionalCourse(args);
      const courses = await withStudy(store => store.courses(courseId));
      const now = Date.now();
      const calendars = await refreshStudyCalendar(courses, now);
      return json({
        ...studyPlan(courses, now, args.minutes, args.assessmentId),
        calendars,
        nextStep: "Use get_learning_strategy with the strategy from each study block. If a new assessment affects the plan, use start_study_session to find scope and create_skill_map to save it. If there are no mapped courses, start a study session.",
      });
    },
  },
];
