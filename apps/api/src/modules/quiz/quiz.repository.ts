import type { Pool, PoolClient } from "pg";
import { conflict, forbidden, notFound } from "../../errors";
import {
  QUESTION_COUNT,
  isUuid,
  questionKindFor,
  scoreAnswers,
  toDeliveredQuestion,
  validateNewQuiz,
  type DeliveredQuestion,
  type NewQuiz,
  type QuestionKind,
  type QuizType,
} from "./quiz.rules";

/**
 * Data access for Quiz_Results and Quiz_Questions. The answer key (correct_option,
 * explanation) is written here and read back only by the scorer and by the result
 * after submission. Delivery reads the quiz_questions_public view, which has no
 * answer columns (DT-08, NFR-14).
 */

export interface DeliveredQuiz {
  quizId: string;
  quizType: QuizType;
  testedLevel: number | null;
  questionCount: number;
  questions: DeliveredQuestion[];
}

export interface SubmissionOutcome {
  quizId: string;
  score: number;
  questionCount: number;
  submittedAt: Date;
}

export interface ResultQuestion extends DeliveredQuestion {
  selectedOption: number | null;
  correctOption: number;
  explanation: string;
}

export interface QuizResultDetail {
  quizId: string;
  quizType: QuizType;
  testedLevel: number | null;
  score: number;
  questionCount: number;
  verifiedLevel: number | null;
  submittedAt: Date;
  questions: ResultQuestion[];
}

export interface QuizAccess {
  quizId: string;
  studentId: string;
}

interface QuizRow {
  quiz_id: string;
  student_id: string;
  quiz_type: QuizType;
  tested_level: number | null;
  question_count: number;
  score: number;
  verified_level: number | null;
  submitted_at: Date | null;
}

type Db = Pool | PoolClient;

const PUBLIC_COLUMNS = "question_id, quiz_id, position, kind, prompt, options";

/** 404 for an unknown or malformed id, 403 for another learner's quiz (NFR-13). */
async function loadOwnedQuiz(db: Db, { quizId, studentId }: QuizAccess, lock = false): Promise<QuizRow> {
  if (!isUuid(quizId)) throw notFound("Quiz not found");
  const { rows } = await db.query<QuizRow>(
    `SELECT quiz_id, student_id, quiz_type, tested_level, question_count, score,
            verified_level, submitted_at
       FROM quiz_results WHERE quiz_id = $1${lock ? " FOR UPDATE" : ""}`,
    [quizId],
  );
  const quiz = rows[0];
  if (!quiz) throw notFound("Quiz not found");
  if (quiz.student_id !== studentId) throw forbidden();
  return quiz;
}

async function inTransaction<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Save a validated quiz and its key, and return it in delivery form (no answers). */
export async function createQuiz(pool: Pool, input: NewQuiz): Promise<DeliveredQuiz> {
  validateNewQuiz(input);
  try {
    return await inTransaction(pool, async (client) => {
      const { rows } = await client.query<{ quiz_id: string }>(
        `INSERT INTO quiz_results (student_id, skill_id, quiz_type, tested_level, question_count)
         VALUES ($1, $2, $3, $4, $5) RETURNING quiz_id`,
        [input.studentId, input.skillId, input.quizType, input.testedLevel, QUESTION_COUNT[input.quizType]],
      );
      const quizId = rows[0].quiz_id;
      const questions = await client.query<DeliveredQuestionRow>(
        `INSERT INTO quiz_questions (quiz_id, kind, prompt, options, correct_option, explanation, position)
         SELECT $1, $2, t.prompt, t.options::jsonb, t.correct_option, t.explanation, t.position
           FROM unnest($3::text[], $4::text[], $5::int[], $6::text[], $7::int[])
             AS t(prompt, options, correct_option, explanation, position)
         RETURNING ${PUBLIC_COLUMNS}`,
        [
          quizId,
          questionKindFor(input.quizType),
          input.questions.map((q) => q.prompt),
          input.questions.map((q) => JSON.stringify(q.options)),
          input.questions.map((q) => q.correctOption),
          input.questions.map((q) => q.explanation),
          input.questions.map((_, i) => i + 1),
        ],
      );
      return {
        quizId,
        quizType: input.quizType,
        testedLevel: input.testedLevel,
        questionCount: QUESTION_COUNT[input.quizType],
        questions: questions.rows.sort((a, b) => a.position - b.position).map(toDeliveredQuestion),
      };
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23503") throw notFound("Learner or skill not found");
    throw error;
  }
}

interface DeliveredQuestionRow {
  question_id: string;
  quiz_id: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  options: string[];
}

/** The quiz as the learner takes it: prompts and options only (DT-08, TC-71). */
export async function getQuizForDelivery(pool: Pool, access: QuizAccess): Promise<DeliveredQuiz> {
  const quiz = await loadOwnedQuiz(pool, access);
  const { rows } = await pool.query<DeliveredQuestionRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM quiz_questions_public WHERE quiz_id = $1 ORDER BY position`,
    [quiz.quiz_id],
  );
  return {
    quizId: quiz.quiz_id,
    quizType: quiz.quiz_type,
    testedLevel: quiz.tested_level,
    questionCount: quiz.question_count,
    questions: rows.map(toDeliveredQuestion),
  };
}

/**
 * Score a submission on the server and close the quiz. The row lock makes concurrent
 * submissions queue, so exactly one wins and the rest get 409.
 */
export async function submitQuiz(
  pool: Pool,
  access: QuizAccess & { answers: unknown },
): Promise<SubmissionOutcome> {
  return inTransaction(pool, async (client) => {
    const quiz = await loadOwnedQuiz(client, access, true);
    if (quiz.submitted_at) throw conflict("This quiz is already submitted");

    const key = await client.query<{ question_id: string; correct_option: number }>(
      "SELECT question_id, correct_option FROM quiz_questions WHERE quiz_id = $1",
      [quiz.quiz_id],
    );
    const { score, selections } = scoreAnswers(
      key.rows.map((r) => ({ questionId: r.question_id, correctOption: r.correct_option })),
      access.answers,
    );

    await client.query(
      `UPDATE quiz_questions q SET selected_option = s.selected_option
         FROM unnest($2::uuid[], $3::int[]) AS s(question_id, selected_option)
        WHERE q.quiz_id = $1 AND q.question_id = s.question_id`,
      [quiz.quiz_id, [...selections.keys()], [...selections.values()]],
    );
    // Second guard besides the row lock: only an open quiz can be closed.
    const { rows } = await client.query<{ submitted_at: Date }>(
      `UPDATE quiz_results SET score = $2, submitted_at = now()
        WHERE quiz_id = $1 AND submitted_at IS NULL RETURNING submitted_at`,
      [quiz.quiz_id, score],
    );
    if (rows.length === 0) throw conflict("This quiz is already submitted");
    return {
      quizId: quiz.quiz_id,
      score,
      questionCount: quiz.question_count,
      submittedAt: rows[0].submitted_at,
    };
  });
}

/** Score, answers and explanations: only after submission (FR-A09, 6.5.3). */
export async function getQuizResult(pool: Pool, access: QuizAccess): Promise<QuizResultDetail> {
  const quiz = await loadOwnedQuiz(pool, access);
  if (!quiz.submitted_at) throw conflict("Results are available after you submit the quiz");

  const { rows } = await pool.query<
    DeliveredQuestionRow & { selected_option: number | null; correct_option: number; explanation: string }
  >(
    `SELECT ${PUBLIC_COLUMNS}, selected_option, correct_option, explanation
       FROM quiz_questions WHERE quiz_id = $1 ORDER BY position`,
    [quiz.quiz_id],
  );
  return {
    quizId: quiz.quiz_id,
    quizType: quiz.quiz_type,
    testedLevel: quiz.tested_level,
    score: quiz.score,
    questionCount: quiz.question_count,
    verifiedLevel: quiz.verified_level,
    submittedAt: quiz.submitted_at,
    questions: rows.map((row) => ({
      ...toDeliveredQuestion(row),
      selectedOption: row.selected_option,
      correctOption: row.correct_option,
      explanation: row.explanation,
    })),
  };
}
