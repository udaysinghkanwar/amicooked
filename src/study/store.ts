import { closeSync, mkdirSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { client } from "../client.js";
import { getSchool, paths } from "../config.js";
import { summarize, type Assessment, type Attempt, type Skill } from "./learning.js";

const require = createRequire(import.meta.url);

interface CourseRow {
  courseId: number;
  name: string;
}

export async function withStudy<T>(run: (store: StudyStore) => T): Promise<T> {
  const host = getSchool().host.toLowerCase();
  const me = await client.whoami() as { Identifier?: string | number };
  if (!me?.Identifier) throw new Error("Brightspace did not identify the signed-in student.");
  const directory = join(paths().home, "study");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, "progress.sqlite");
  closeSync(openSync(file, "a", 0o600));

  // The npm CLI uses Node; standalone releases use Bun's bundled SQLite binding.
  const Database: typeof DatabaseSync = process.versions.bun
    ? require("bun:sqlite").Database
    : require("node:sqlite").DatabaseSync;
  const db = new Database(file);
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS study_course (
        student TEXT, courseId INTEGER, name TEXT NOT NULL,
        PRIMARY KEY (student, courseId)
      );
      CREATE TABLE IF NOT EXISTS study_skill (
        student TEXT, courseId INTEGER, skillId TEXT, data TEXT NOT NULL,
        PRIMARY KEY (student, courseId, skillId)
      );
      CREATE TABLE IF NOT EXISTS study_assessment (
        student TEXT, courseId INTEGER, assessmentId TEXT, data TEXT NOT NULL,
        PRIMARY KEY (student, courseId, assessmentId)
      );
      CREATE TABLE IF NOT EXISTS study_attempt (
        student TEXT, courseId INTEGER, skillId TEXT, question TEXT, data TEXT NOT NULL,
        PRIMARY KEY (student, courseId, skillId, question)
      );
    `);
    return run(new StudyStore(db, JSON.stringify([host, String(me.Identifier)])));
  } finally {
    db.close();
  }
}

class StudyStore {
  constructor(private db: DatabaseSync, private student: string) {}

  saveMap(course: CourseRow, skills: Skill[], assessment?: Assessment) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare(`
        INSERT INTO study_course VALUES (?, ?, ?)
        ON CONFLICT(student, courseId) DO UPDATE SET name = excluded.name
      `).run(this.student, course.courseId, course.name);
      const save = this.db.prepare(`
        INSERT INTO study_skill VALUES (?, ?, ?, ?)
        ON CONFLICT(student, courseId, skillId) DO UPDATE SET data = excluded.data
      `);
      for (const skill of skills) save.run(this.student, course.courseId, skill.id, JSON.stringify(skill));
      if (assessment) {
        this.db.prepare(`
          INSERT INTO study_assessment VALUES (?, ?, ?, ?)
          ON CONFLICT(student, courseId, assessmentId) DO UPDATE SET data = excluded.data
        `).run(this.student, course.courseId, assessment.id, JSON.stringify({
          ...assessment, skillIds: skills.map(skill => skill.id),
        }));
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  record(courseId: number, skillId: string, attempt: Attempt) {
    const result = this.db.prepare(`
      INSERT INTO study_attempt
      SELECT student, courseId, skillId, ?, ? FROM study_skill
      WHERE student = ? AND courseId = ? AND skillId = ?
      ON CONFLICT(student, courseId, skillId, question) DO NOTHING
    `).run(attempt.question, JSON.stringify(attempt), this.student, courseId, skillId);
    const skill = this.mastery(courseId).find(item => item.id === skillId);
    if (!skill) throw new Error("Unknown skill. Call get_mastery or create_skill_map first.");
    return { recorded: Number(result.changes) === 1, skill };
  }

  mastery(courseId: number) {
    const skills = this.db.prepare(
      "SELECT data FROM study_skill WHERE student = ? AND courseId = ? ORDER BY skillId",
    ).all(this.student, courseId);
    const history = this.db.prepare(
      "SELECT skillId, data FROM study_attempt WHERE student = ? AND courseId = ? ORDER BY rowid",
    ).all(this.student, courseId);
    const bySkill = new Map<string, Attempt[]>();
    for (const row of history) {
      const key = String(row.skillId);
      const attempts = bySkill.get(key) ?? [];
      attempts.push(JSON.parse(String(row.data)) as Attempt);
      bySkill.set(key, attempts);
    }
    return skills.map(row => {
      const skill = JSON.parse(String(row.data)) as Skill;
      return summarize(skill, bySkill.get(skill.id) ?? []);
    });
  }

  courses(courseId?: number) {
    const courses = this.db.prepare(
      "SELECT courseId, name FROM study_course WHERE student = ? ORDER BY name, courseId",
    ).all(this.student) as unknown as CourseRow[];
    return courses.filter(course => courseId === undefined || course.courseId === courseId).map(course => {
      const assessments = this.db.prepare(
        "SELECT data FROM study_assessment WHERE student = ? AND courseId = ? ORDER BY assessmentId",
      ).all(this.student, course.courseId).map(row => JSON.parse(String(row.data)) as Assessment & { skillIds: string[] });
      return { ...course, assessments, skills: this.mastery(course.courseId) };
    });
  }
}

export type StudyCourse = ReturnType<StudyStore["courses"]>[number];
