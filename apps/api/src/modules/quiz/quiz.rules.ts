import { badRequest } from "../../errors";

/** Pure quiz rules: no database, no HTTP. The repository calls these. */

export type QuizType = "initial" | "retest" | "lesson_check";
export type QuestionKind = "skill_quiz" | "lesson_check";

/** A skill quiz has 10 questions; a re-test and a lesson check have 5 (FR-A09, FR-A11, FR-B29). */
export const QUESTION_COUNT: Readonly<Record<QuizType, number>> = {
  initial: 10,
  retest: 5,
  lesson_check: 5,
};

const QUIZ_LABEL: Readonly<Record<QuizType, string>> = {
  initial: "a skill quiz",
  retest: "a re-test",
  lesson_check: "a lesson check",
};

const OPTIONS_PER_QUESTION = 4;
const MAX_PROMPT_CHARS = 1000;
const MAX_OPTION_CHARS = 300;
const MAX_EXPLANATION_CHARS = 2000;

export interface NewQuizQuestion {
  prompt: string;
  options: string[];
  /** Index into options. Stored server-side only (DT-08). */
  correctOption: number;
  explanation: string;
}

export interface NewQuiz {
  studentId: string;
  skillId: string;
  quizType: QuizType;
  /** The level the quiz tests: the claimed level, or one lower for a re-test (1 to 3). */
  testedLevel: 1 | 2 | 3;
  questions: NewQuizQuestion[];
}

/** What the browser may see before submission. No key, no explanation (DT-08, NFR-14). */
export interface DeliveredQuestion {
  questionId: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  options: string[];
}

export interface SubmittedAnswer {
  questionId: string;
  selectedOption: number;
}

export interface AnswerKeyEntry {
  questionId: string;
  correctOption: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function questionKindFor(quizType: QuizType): QuestionKind {
  return quizType === "lesson_check" ? "lesson_check" : "skill_quiz";
}

function isText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function questionIssues(q: NewQuizQuestion, n: number): string[] {
  const issues: string[] = [];
  if (!isText(q?.prompt, MAX_PROMPT_CHARS)) {
    issues.push(`question ${n} prompt must not be empty or longer than ${MAX_PROMPT_CHARS} characters`);
  }
  if (!Array.isArray(q?.options) || q.options.length !== OPTIONS_PER_QUESTION) {
    issues.push(`question ${n} must have exactly ${OPTIONS_PER_QUESTION} options`);
  } else if (!q.options.every((o) => isText(o, MAX_OPTION_CHARS))) {
    issues.push(`question ${n} options must be text of 1 to ${MAX_OPTION_CHARS} characters`);
  } else if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== OPTIONS_PER_QUESTION) {
    issues.push(`question ${n} options must all be different`);
  }
  if (!Number.isInteger(q?.correctOption) || q.correctOption < 0 || q.correctOption > 3) {
    issues.push(`question ${n} correct option must be a whole number from 0 to 3`);
  }
  if (typeof q?.explanation !== "string" || q.explanation.length > MAX_EXPLANATION_CHARS) {
    issues.push(`question ${n} explanation must be text of at most ${MAX_EXPLANATION_CHARS} characters`);
  }
  return issues;
}

/** Check a generated quiz before it is saved (AI-02, AI-03). Throws 400 with every problem found. */
export function validateNewQuiz(quiz: NewQuiz): void {
  const issues: string[] = [];
  if (!isUuid(quiz.studentId)) issues.push("studentId must be a UUID");
  if (!isUuid(quiz.skillId)) issues.push("skillId must be a UUID");

  const expected = QUESTION_COUNT[quiz.quizType];
  if (expected === undefined) {
    issues.push("quizType must be initial, retest or lesson_check");
  } else if (!Array.isArray(quiz.questions) || quiz.questions.length !== expected) {
    issues.push(`${QUIZ_LABEL[quiz.quizType]} must have exactly ${expected} questions`);
  }
  if (![1, 2, 3].includes(quiz.testedLevel)) {
    issues.push("tested level must be 1, 2 or 3 (no quiz is made for level None)");
  }
  if (Array.isArray(quiz.questions)) {
    quiz.questions.slice(0, 10).forEach((q, i) => issues.push(...questionIssues(q, i + 1)));
  }
  if (issues.length > 0) throw badRequest("The quiz is not valid", issues);
}

/**
 * Score a submission against the server's key (FR-A10, FR-B29). Only questionId and
 * selectedOption are read from each answer, so a forged score field is ignored.
 */
export function scoreAnswers(
  key: AnswerKeyEntry[],
  answers: unknown,
): { score: number; selections: Map<string, number> } {
  if (!Array.isArray(answers)) throw badRequest("answers must be a list of answers");
  if (answers.length > key.length * 2) {
    throw badRequest("every question must be answered exactly once");
  }

  const correctById = new Map(key.map((k) => [k.questionId, k.correctOption]));
  const selections = new Map<string, number>();
  const issues = new Set<string>();
  let score = 0;

  for (const raw of answers) {
    const answer = (raw ?? {}) as Partial<SubmittedAnswer>;
    const { questionId, selectedOption } = answer;
    if (typeof questionId !== "string" || !correctById.has(questionId)) {
      issues.add("an answer is for a question that is not in this quiz");
      continue;
    }
    if (selections.has(questionId)) {
      issues.add("a question is answered more than once");
      continue;
    }
    if (
      typeof selectedOption !== "number" ||
      !Number.isInteger(selectedOption) ||
      selectedOption < 0 ||
      selectedOption > 3
    ) {
      issues.add("each selected option must be a whole number from 0 to 3");
      continue;
    }
    selections.set(questionId, selectedOption);
    if (correctById.get(questionId) === selectedOption) score += 1;
  }

  if (selections.size !== key.length) issues.add("every question must be answered exactly once");
  if (issues.size > 0) throw badRequest("The answers are not valid", [...issues]);
  return { score, selections };
}

/** Pick the delivery fields by name, so a new column can never slip into a response. */
export function toDeliveredQuestion(row: {
  question_id: string;
  position: number;
  kind: string;
  prompt: string;
  options: unknown;
}): DeliveredQuestion {
  return {
    questionId: row.question_id,
    position: row.position,
    kind: row.kind as QuestionKind,
    prompt: row.prompt,
    options: row.options as string[],
  };
}
