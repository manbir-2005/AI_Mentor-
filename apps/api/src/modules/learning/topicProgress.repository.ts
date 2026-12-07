import type { TopicProgress } from "@ai-mentor/shared";
import type { PoolClient } from "pg";
import { query } from "../../db/pool";
import { createTopicProgressSchema, markTopicDoneSchema } from "./topicProgress.schema";

export type TopicProgressRow = TopicProgress;

export interface CreateTopicProgressParams {
  pathId: string;
  skillKey: string;
  topic: string;
  topicOrder?: number;
  done?: boolean;
}

export interface MarkTopicDoneParams {
  pathId: string;
  skillKey: string;
  topic: string;
  done?: boolean;
}

const TOPIC_PROGRESS_COLUMNS = `
  progress_id AS "progressId",
  path_id AS "pathId",
  skill_key AS "skillKey",
  topic,
  topic_order AS "topicOrder",
  done
`;

export function createPgTopicProgressRepository() {
  return {
    async createTopic(
      params: CreateTopicProgressParams,
      client?: PoolClient,
    ): Promise<TopicProgressRow> {
      const parsed = createTopicProgressSchema.parse(params);
      const rows = await query<TopicProgressRow>(
        `INSERT INTO topic_progress (path_id, skill_key, topic, topic_order, done)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING ${TOPIC_PROGRESS_COLUMNS}`,
        [parsed.pathId, parsed.skillKey, parsed.topic, parsed.topicOrder, parsed.done],
        client,
      );
      return rows[0];
    },

    async listByPath(pathId: string, client?: PoolClient): Promise<TopicProgressRow[]> {
      return query<TopicProgressRow>(
        `SELECT ${TOPIC_PROGRESS_COLUMNS}
         FROM topic_progress
         WHERE path_id = $1
         ORDER BY skill_key ASC, topic_order ASC, topic ASC`,
        [pathId],
        client,
      );
    },

    async listByPathAndSkill(
      pathId: string,
      skillKey: string,
      client?: PoolClient,
    ): Promise<TopicProgressRow[]> {
      return query<TopicProgressRow>(
        `SELECT ${TOPIC_PROGRESS_COLUMNS}
         FROM topic_progress
         WHERE path_id = $1 AND skill_key = $2
         ORDER BY topic_order ASC, topic ASC`,
        [pathId, skillKey],
        client,
      );
    },

    async markTopicDone(
      params: MarkTopicDoneParams,
      client?: PoolClient,
    ): Promise<TopicProgressRow | null> {
      const parsed = markTopicDoneSchema.parse(params);
      const rows = await query<TopicProgressRow>(
        `UPDATE topic_progress
         SET done = $4
         WHERE path_id = $1 AND skill_key = $2 AND topic = $3
         RETURNING ${TOPIC_PROGRESS_COLUMNS}`,
        [parsed.pathId, parsed.skillKey, parsed.topic, parsed.done],
        client,
      );
      return rows[0] ?? null;
    },
  };
}

export const defaultTopicProgressRepository = createPgTopicProgressRepository();
