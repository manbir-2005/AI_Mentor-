import type {
  DashboardPathItem,
  DashboardSkill,
  DashboardView,
  Level,
  NextTopic,
  RoleSkill,
} from "@ai-mentor/shared";
import { orderPathItems } from "../path/ordering";

/** Pure dashboard rules (FR-B17 to FR-B20). No database, no AI, same input gives the same view. */

export const NOT_SURE_LABEL = "Not sure yet";
/** The web page that ranks roles by fit (FR-A05, FR-B11). */
export const ROLE_RANKING_LINK = "/roles";

export interface RoleSkillRow extends RoleSkill {
  skillName: string;
}

export interface DashboardInput {
  pathId: string | null;
  role: { roleId: string; name: string } | null;
  /** The target role's skills; empty for an undecided learner. */
  roleSkills: RoleSkillRow[];
  /** The six Foundation skills, used as the path when there is no role (FR-B14). */
  foundationSkills: Array<{ skillKey: string; skillName: string }>;
  /** student_skills.verified_level by skill key; null or missing means never verified. */
  verified: Record<string, Level | null>;
  /** Outline topics by skill key, for the learner's current level and prompt version. Missing = no outline yet. */
  outlines: Record<string, string[]>;
  /** Topics marked done in this path (topic_progress). */
  doneTopics: ReadonlySet<string>;
}

/** Own keys only: a skill key such as "constructor" must not read Object.prototype. */
const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

const levelOf = (verified: DashboardInput["verified"], skillKey: string): Level =>
  own(verified, skillKey) ?? 0;

/**
 * FR-B20: 100 x sum(min(verified, target)) / sum(target), rounded down. Proven skills count,
 * an unverified claim counts as 0. Null when there is no role to measure against.
 */
export function percentComplete(
  roleSkills: Array<Pick<RoleSkill, "skillKey" | "targetLevel">>,
  verified: DashboardInput["verified"],
): number | null {
  const target = roleSkills.reduce((sum, s) => sum + s.targetLevel, 0);
  if (target === 0) return null;
  const reached = roleSkills.reduce(
    (sum, s) => sum + Math.min(levelOf(verified, s.skillKey), s.targetLevel),
    0,
  );
  return Math.floor((100 * reached) / target);
}

/**
 * FR-B19: the first unfinished topic of the first unfinished path item. An item is finished
 * when every topic in its outline is done; an item with no outline yet is unfinished, and
 * then the topic is unknown until the outline is generated. Null when the path is done.
 */
export function findNextTopic(
  items: Array<{ skillKey: string; skillName: string }>,
  outlines: DashboardInput["outlines"],
  doneTopics: ReadonlySet<string>,
): NextTopic | null {
  for (const { skillKey, skillName } of items) {
    const topics = own(outlines, skillKey);
    if (!topics) {
      return { skillKey, skillName, topic: null, topicNumber: null, topicCount: null };
    }
    const index = topics.findIndex((topic) => !doneTopics.has(topic));
    if (index >= 0) {
      return { skillKey, skillName, topic: topics[index], topicNumber: index + 1, topicCount: topics.length };
    }
  }
  return null;
}

function toItem(
  skill: { skillKey: string; skillName: string },
  position: number,
  gap: number | null,
  input: DashboardInput,
): DashboardPathItem {
  const topics = own(input.outlines, skill.skillKey);
  const topicsDone = topics ? topics.filter((t) => input.doneTopics.has(t)).length : 0;
  return {
    position,
    skillKey: skill.skillKey,
    skillName: skill.skillName,
    gap,
    finished: topics !== undefined && topicsDone === topics.length,
    topicsDone,
    topicsTotal: topics ? topics.length : null,
  };
}

export function buildDashboard(input: DashboardInput): DashboardView {
  if (!input.role) {
    // Undecided (FR-B14, FR-B17): Foundation skills as the path, and a link to the ranking.
    const items = input.foundationSkills.map((s, i) => toItem(s, i + 1, null, input));
    return {
      pathId: input.pathId,
      roleId: null,
      role: NOT_SURE_LABEL,
      roleRankingLink: ROLE_RANKING_LINK,
      skills: input.foundationSkills.map((s) => ({
        skillKey: s.skillKey,
        skillName: s.skillName,
        verifiedLevel: levelOf(input.verified, s.skillKey),
        targetLevel: null,
        proven: false,
      })),
      items,
      nextTopic: findNextTopic(input.foundationSkills, input.outlines, input.doneTopics),
      percentComplete: null,
    };
  }

  const names = new Map(input.roleSkills.map((s) => [s.skillKey, s.skillName]));
  // Same order as the path builder (FR-B07); proven skills are not path items (FR-B03).
  // An own key per role skill, so ordering.ts never reads an inherited Object.prototype value.
  const levels = Object.fromEntries(input.roleSkills.map((s) => [s.skillKey, levelOf(input.verified, s.skillKey)]));
  const ordered = orderPathItems(input.roleSkills, levels)
    .filter((item) => item.gap > 0)
    .map((item) => ({ skillKey: item.skillKey, skillName: names.get(item.skillKey) ?? item.skillKey, gap: item.gap }));

  const skills: DashboardSkill[] = [...input.roleSkills]
    .sort((a, b) => a.skillKey.localeCompare(b.skillKey))
    .map((s) => {
      const verifiedLevel = levelOf(input.verified, s.skillKey);
      return {
        skillKey: s.skillKey,
        skillName: s.skillName,
        verifiedLevel,
        targetLevel: s.targetLevel,
        proven: verifiedLevel >= s.targetLevel,
      };
    });

  return {
    pathId: input.pathId,
    roleId: input.role.roleId,
    role: input.role.name,
    roleRankingLink: null,
    skills,
    items: ordered.map((item, i) => toItem(item, i + 1, item.gap, input)),
    nextTopic: findNextTopic(ordered, input.outlines, input.doneTopics),
    percentComplete: percentComplete(input.roleSkills, input.verified),
  };
}
