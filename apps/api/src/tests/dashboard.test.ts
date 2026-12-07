import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import {
  NOT_SURE_LABEL,
  ROLE_RANKING_LINK,
  buildDashboard,
  findNextTopic,
  percentComplete,
  type DashboardInput,
  type RoleSkillRow,
} from "../modules/dashboard/dashboard.logic";
import { parseOutlineTopics } from "../modules/dashboard/dashboard.schema";

const devops: RoleSkillRow[] = [
  { skillKey: "linux", skillName: "Linux", targetLevel: 2, importance: 3, stage: 1, prerequisites: [] },
  { skillKey: "docker", skillName: "Docker", targetLevel: 3, importance: 3, stage: 2, prerequisites: ["linux"] },
  { skillKey: "python", skillName: "Python", targetLevel: 1, importance: 2, stage: 1, prerequisites: [] },
];

function input(overrides: Partial<DashboardInput> = {}): DashboardInput {
  return {
    pathId: "path-1",
    role: { roleId: "role-1", name: "DevOps Engineer" },
    roleSkills: devops,
    foundationSkills: [],
    verified: {},
    outlines: {},
    doneTopics: new Set(),
    ...overrides,
  };
}

describe("percentComplete (FR-B20)", () => {
  it("is 50 when verified levels sum to half the target total", () => {
    // targets 2 + 3 + 1 = 6; verified 2 + 1 + 0 = 3
    expect(percentComplete(devops, { linux: 2, docker: 1 })).toBe(50);
  });

  it("rounds down", () => {
    // 4 of 6 = 66.67
    expect(percentComplete(devops, { linux: 2, docker: 2 })).toBe(66);
  });

  it("caps a skill above its target at the target, so it never passes 100", () => {
    const twoSkills = devops.slice(0, 2);
    expect(percentComplete(twoSkills, { linux: 3, docker: 3 })).toBe(100);
    expect(percentComplete(twoSkills, { linux: 3, docker: 0 })).toBe(40);
  });

  it("counts proven skills, so a learner with proven skills does not start at 0", () => {
    expect(percentComplete(devops, { linux: 2 })).toBe(33);
  });

  it("counts an unverified claim as 0", () => {
    expect(percentComplete(devops, { linux: null, docker: null, python: null })).toBe(0);
  });

  it("has no value without a role", () => {
    expect(percentComplete([], {})).toBeNull();
  });
});

describe("findNextTopic (FR-B19)", () => {
  const items = [
    { skillKey: "linux", skillName: "Linux" },
    { skillKey: "docker", skillName: "Docker" },
  ];

  it("is the first unfinished topic of the first unfinished item", () => {
    const outlines = { linux: ["Shell", "Files", "Processes", "Permissions"] };
    expect(findNextTopic(items, outlines, new Set(["Shell"]))).toEqual({
      skillKey: "linux",
      skillName: "Linux",
      topic: "Files",
      topicNumber: 2,
      topicCount: 4,
    });
  });

  it("moves to the following topic when a topic is finished", () => {
    const outlines = { linux: ["Shell", "Files", "Processes", "Permissions"] };
    const done = new Set(["Shell", "Files"]);
    expect(findNextTopic(items, outlines, done)?.topic).toBe("Processes");
  });

  it("moves to the next item when every topic of an item is done", () => {
    const outlines = {
      linux: ["Shell", "Files", "Processes", "Permissions"],
      docker: ["Images", "Containers", "Volumes", "Compose"],
    };
    const done = new Set(["Shell", "Files", "Processes", "Permissions"]);
    expect(findNextTopic(items, outlines, done)).toMatchObject({ skillKey: "docker", topic: "Images" });
  });

  it("treats an item with no outline yet as unfinished, with no topic", () => {
    expect(findNextTopic(items, {}, new Set())).toEqual({
      skillKey: "linux",
      skillName: "Linux",
      topic: null,
      topicNumber: null,
      topicCount: null,
    });
  });

  it("stops at an item with no outline even if a later item has topics left", () => {
    const outlines = { docker: ["Images", "Containers", "Volumes", "Compose"] };
    expect(findNextTopic(items, outlines, new Set())).toMatchObject({ skillKey: "linux", topic: null });
  });

  it("is null when every item is finished", () => {
    const outlines = { linux: ["A", "B", "C", "D"], docker: ["E", "F", "G", "H"] };
    expect(findNextTopic(items, outlines, new Set(["A", "B", "C", "D", "E", "F", "G", "H"]))).toBeNull();
  });

  it("is null for an empty path", () => {
    expect(findNextTopic([], {}, new Set())).toBeNull();
  });
});

describe("buildDashboard (FR-B17 to FR-B20)", () => {
  it("shows the target role and no ranking link for a learner with a role (FR-B17)", () => {
    const view = buildDashboard(input());
    expect(view.role).toBe("DevOps Engineer");
    expect(view.roleId).toBe("role-1");
    expect(view.roleRankingLink).toBeNull();
  });

  it("lists every role skill with verified and target level, an unverified claim as 0 (FR-B18)", () => {
    const view = buildDashboard(input({ verified: { linux: 2, docker: null } }));
    expect(view.skills).toEqual([
      { skillKey: "docker", skillName: "Docker", verifiedLevel: 0, targetLevel: 3, proven: false },
      { skillKey: "linux", skillName: "Linux", verifiedLevel: 2, targetLevel: 2, proven: true },
      { skillKey: "python", skillName: "Python", verifiedLevel: 0, targetLevel: 1, proven: false },
    ]);
  });

  it("orders path items with the existing path ordering and leaves proven skills out", () => {
    const view = buildDashboard(input({ verified: { linux: 2 } }));
    expect(view.items.map((i) => i.skillKey)).toEqual(["docker", "python"]);
    expect(view.items[0]).toMatchObject({ position: 1, gap: 3, finished: false });
  });

  it("marks an item finished only when every topic in its outline is done", () => {
    const view = buildDashboard(
      input({
        verified: { linux: 1 },
        outlines: { linux: ["A", "B", "C", "D"], docker: ["E", "F", "G", "H"] },
        doneTopics: new Set(["A", "B", "C", "D", "E"]),
      }),
    );
    expect(view.items.map((i) => [i.skillKey, i.finished, i.topicsDone, i.topicsTotal])).toEqual([
      ["linux", true, 4, 4],
      ["docker", false, 1, 4],
      ["python", false, 0, null],
    ]);
    expect(view.nextTopic).toMatchObject({ skillKey: "docker", topic: "F" });
  });

  it("keeps percent complete the same when a lesson check finishes a topic (FR-B04, FR-B20)", () => {
    const before = buildDashboard(input({ verified: { linux: 1 }, outlines: { linux: ["A", "B", "C", "D"] } }));
    const after = buildDashboard(
      input({ verified: { linux: 1 }, outlines: { linux: ["A", "B", "C", "D"] }, doneTopics: new Set(["A"]) }),
    );
    expect(after.nextTopic?.topic).toBe("B");
    expect(after.percentComplete).toBe(before.percentComplete);
  });

  it("gives an undecided learner 'Not sure yet', the ranking link and the Foundation path (FR-B17, FR-B14)", () => {
    const view = buildDashboard(
      input({
        pathId: null,
        role: null,
        roleSkills: [],
        foundationSkills: [
          { skillKey: "python_basics", skillName: "Python basics" },
          { skillKey: "git_github", skillName: "Git and GitHub" },
        ],
        verified: { git_github: 1 },
      }),
    );
    expect(view.role).toBe(NOT_SURE_LABEL);
    expect(view.roleId).toBeNull();
    expect(view.roleRankingLink).toBe(ROLE_RANKING_LINK);
    expect(view.skills).toEqual([
      { skillKey: "python_basics", skillName: "Python basics", verifiedLevel: 0, targetLevel: null, proven: false },
      { skillKey: "git_github", skillName: "Git and GitHub", verifiedLevel: 1, targetLevel: null, proven: false },
    ]);
    expect(view.items.map((i) => i.skillKey)).toEqual(["python_basics", "git_github"]);
    expect(view.items[0].gap).toBeNull();
    expect(view.percentComplete).toBeNull();
    expect(view.nextTopic).toMatchObject({ skillKey: "python_basics", topic: null });
  });

  it("treats skill keys that shadow Object.prototype as ordinary keys, not inherited values", () => {
    const odd: RoleSkillRow[] = ["constructor", "toString", "__proto__"].map((skillKey) => ({
      skillKey,
      skillName: skillKey,
      targetLevel: 2,
      importance: 2,
      stage: 1,
      prerequisites: [],
    }));
    const empty = buildDashboard(input({ roleSkills: odd }));
    expect(empty.skills.map((s) => s.verifiedLevel)).toEqual([0, 0, 0]);
    expect(empty.percentComplete).toBe(0);
    expect(empty.nextTopic).toMatchObject({ topic: null });

    const view = buildDashboard(
      input({
        roleSkills: odd,
        verified: Object.fromEntries([["__proto__", 2]]),
        outlines: Object.fromEntries([["constructor", ["A", "B", "C", "D"]]]),
      }),
    );
    expect(view.skills.find((s) => s.skillKey === "__proto__")?.verifiedLevel).toBe(2);
    expect(view.percentComplete).toBe(33);
    expect(view.nextTopic).toMatchObject({ skillKey: "constructor", topic: "A" });
  });

  it("gives the same answer for the same input every time (no AI, deterministic)", () => {
    const runs = new Set(
      Array.from({ length: 100 }, () =>
        JSON.stringify(buildDashboard(input({ verified: { linux: 1, docker: 2 } }))),
      ),
    );
    expect(runs.size).toBe(1);
  });
});

describe("parseOutlineTopics (topic_outlines.topics is jsonb)", () => {
  it("reads a list of titles", () => {
    expect(parseOutlineTopics(["Shell", "Files"])).toEqual(["Shell", "Files"]);
  });

  it("reads a list of objects with a title", () => {
    expect(parseOutlineTopics([{ title: "Shell" }, { title: "Files", summary: "x" }])).toEqual([
      "Shell",
      "Files",
    ]);
  });

  it.each([null, "Shell", { topics: ["Shell"] }, [1, 2], [], [{ name: "Shell" }]])(
    "treats %j as no outline",
    (value) => {
      expect(parseOutlineTopics(value)).toBeNull();
    },
  );
});

describe("dashboard routes need a token (IF-08, NFR-12)", () => {
  const app = createApp();

  it.each(["/api/v1/learning/dashboard", "/api/v1/path", "/api/v1/path/0b6f6d1e-6a2a-4f70-9a43-6c1e2f3a4b5c"])(
    "GET %s without a token gives 401",
    async (url) => {
      const response = await request(app).get(url);
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    },
  );

  it("rejects a forged token with 401", async () => {
    const response = await request(app)
      .get("/api/v1/learning/dashboard")
      .set("Authorization", "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.");
    expect(response.status).toBe(401);
  });
});
