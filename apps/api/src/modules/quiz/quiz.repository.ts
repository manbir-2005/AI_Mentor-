import type { Level } from "@ai-mentor/shared";
import type { PoolClient } from "pg";
import { query } from "../../db/pool";
import { quizScoreSchema, verifiedLevelSchema } from "./quiz.schema";

export interface QuizResultRow {
  quizId: string;
  studentId: string;
  skillId: string;
  score: number | null;
  verifiedLevel: Level | null;
  createdAt: string;
}

export interface CreatePendingQuizParams {
  studentId: string;
  skillId: string;
}

export interface CompleteQuizParams {
  quizId: string;
  score: number;
  verifiedLevel: Level;
}

const QUIZ_RESULT_COLUMNS = `
  quiz_id AS "quizId",
  student_id AS "studentId",
  skill_id AS "skillId",
  score,
  verified_level AS "verifiedLevel",
  created_at::text AS "createdAt"
`;

export function createPgQuizRepository() {
  return {
    async createPendingQuiz(
      params: CreatePendingQuizParams,
      client?: PoolClient,
    ): Promise<QuizResultRow> {
      const rows = await query<QuizResultRow>(
        `INSERT INTO quiz_results (student_id, skill_id, score, verified_level)
         VALUES ($1, $2, NULL, NULL)
         RETURNING ${QUIZ_RESULT_COLUMNS}`,
        [params.studentId, params.skillId],
        client,
      );
      return rows[0];
    },

    async completeQuiz(
      params: CompleteQuizParams,
      client?: PoolClient,
    ): Promise<QuizResultRow | null> {
      const score = quizScoreSchema.parse(params.score);
      const verifiedLevel = verifiedLevelSchema.parse(params.verifiedLevel);

      const rows = await query<QuizResultRow>(
        `UPDATE quiz_results
         SET score = $2,
             verified_level = $3
         WHERE quiz_id = $1
         RETURNING ${QUIZ_RESULT_COLUMNS}`,
        [params.quizId, score, verifiedLevel],
        client,
      );
      return rows[0] ?? null;
    },

    async findById(quizId: string, client?: PoolClient): Promise<QuizResultRow | null> {
      const rows = await query<QuizResultRow>(
        `SELECT ${QUIZ_RESULT_COLUMNS}
         FROM quiz_results
         WHERE quiz_id = $1
         LIMIT 1`,
        [quizId],
        client,
      );
      return rows[0] ?? null;
    },
  };
}

export const defaultQuizRepository = createPgQuizRepository();
