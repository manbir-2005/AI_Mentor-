import type { SiteReview, SiteStats } from "@ai-mentor/shared";
import type { QueryResultRow } from "pg";
import { query } from "../../db/pool";

interface StatsRow extends QueryResultRow {
  learners: number;
  roles: number;
  skills: number;
  paths: number;
  lessons: number;
  outlines: number;
  quizzes: number;
  reviews: number;
  average_rating: string;
}

interface ReviewRow extends QueryResultRow {
  review_id: string;
  email: string;
  role: string;
  rating: number;
  title: string;
  body: string;
  created_at: Date;
}

/** Everything the landing page claims is counted from the real database. */
export async function siteStats(): Promise<SiteStats> {
  const rows = await query<StatsRow>(
    `SELECT
       (SELECT COUNT(*) FROM users)::int AS learners,
       (SELECT COUNT(*) FROM roles)::int AS roles,
       (SELECT COUNT(*) FROM skills)::int AS skills,
       (SELECT COUNT(*) FROM learning_path)::int AS paths,
       (SELECT COUNT(*) FROM lessons)::int AS lessons,
       (SELECT COUNT(*) FROM topic_outlines)::int AS outlines,
       (SELECT COUNT(*) FROM quiz_results)::int AS quizzes,
       (SELECT COUNT(*) FROM reviews)::int AS reviews,
       COALESCE((SELECT AVG(rating) FROM reviews), 0) AS average_rating`,
  );
  const row = rows[0];
  return {
    learners: row.learners,
    roles: row.roles,
    skills: row.skills,
    paths: row.paths,
    lessons: row.lessons,
    outlines: row.outlines,
    quizzes: row.quizzes,
    reviews: row.reviews,
    averageRating: Math.round(Number(row.average_rating) * 10) / 10,
  };
}

function authorName(email: string): string {
  const local = email.split("@")[0];
  if (/^learner\d+$/.test(local)) return `Learner ${local.slice(7)}`;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

export async function siteReviews(): Promise<SiteReview[]> {
  const rows = await query<ReviewRow>(
    `SELECT r.review_id, u.email, r.role, r.rating, r.title, r.body, r.created_at
       FROM reviews r JOIN users u ON u.user_id = r.user_id
      ORDER BY r.created_at DESC, r.review_id DESC`,
  );
  return rows.map((row) => ({
    id: row.review_id,
    author: authorName(row.email),
    role: row.role,
    rating: row.rating,
    title: row.title,
    body: row.body,
    createdAt: row.created_at.toISOString(),
  }));
}
