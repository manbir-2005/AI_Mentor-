import { describe, expect, it } from "vitest";
import { ApiError } from "../errors";
import {
  QUESTION_COUNT,
  scoreAnswers,
  toDeliveredQuestion,
  validateNewQuiz,
  type NewQuiz,
} from "../modules/quiz/quiz.rules";

const STUDENT = "6f1c9a52-2a4b-4c55-9d1e-0b7f1f0d9a11";
const SKILL = "a3d5e7f9-1b2c-4d4e-8f6a-7b8c9d0e1f22";

function question(i: number) {
  return {
    prompt: `Question ${i}?`,
    options: ["A", "B", "C", "D"],
    correctOption: i % 4,
    explanation: `Because ${i}`,
  };
}

function quiz(overrides: Partial<NewQuiz> = {}): NewQuiz {
  return {
    studentId: STUDENT,
    skillId: SKILL,
    quizType: "initial",
    testedLevel: 2,
    questions: Array.from({ length: 10 }, (_, i) => question(i)),
    ...overrides,
  };
}

function expectBadRequest(fn: () => unknown, pattern: RegExp) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
    expect(JSON.stringify((error as ApiError).toBody())).toMatch(pattern);
    return;
  }
  throw new Error("expected a 400 validation error");
}

describe("validateNewQuiz (FR-A09, FR-A11, FR-B29, AI-03)", () => {
  it("accepts a 10-question skill quiz", () => {
    expect(() => validateNewQuiz(quiz())).not.toThrow();
  });

  it("uses 10 questions for a skill quiz and 5 for a re-test or lesson check", () => {
    expect(QUESTION_COUNT).toEqual({ initial: 10, retest: 5, lesson_check: 5 });
  });

  it("accepts a 5-question re-test", () => {
    const retest = quiz({ quizType: "retest", questions: quiz().questions.slice(0, 5) });
    expect(() => validateNewQuiz(retest)).not.toThrow();
  });

  it("rejects a skill quiz with 9 questions (TC-41)", () => {
    expectBadRequest(
      () => validateNewQuiz(quiz({ questions: quiz().questions.slice(0, 9) })),
      /exactly 10 questions/,
    );
  });

  it("rejects a question that does not have exactly 4 options", () => {
    const questions = quiz().questions;
    questions[3] = { ...questions[3], options: ["A", "B", "C"] };
    expectBadRequest(() => validateNewQuiz(quiz({ questions })), /question 4.*4 options/i);
  });

  it("rejects a correct option outside 0 to 3", () => {
    const questions = quiz().questions;
    questions[0] = { ...questions[0], correctOption: 4 };
    expectBadRequest(() => validateNewQuiz(quiz({ questions })), /correct option/i);
  });

  it("rejects duplicate options in one question", () => {
    const questions = quiz().questions;
    questions[1] = { ...questions[1], options: ["A", "A", "C", "D"] };
    expectBadRequest(() => validateNewQuiz(quiz({ questions })), /different/i);
  });

  it("rejects a tested level outside 1 to 3 (no quiz for level None, FR-A12)", () => {
    expectBadRequest(
      () => validateNewQuiz(quiz({ testedLevel: 0 as unknown as 1 })),
      /tested level/i,
    );
  });

  it("rejects ids that are not UUIDs before they reach the database", () => {
    expectBadRequest(() => validateNewQuiz(quiz({ studentId: "1 OR 1=1" })), /studentId/);
  });

  it("rejects an empty prompt", () => {
    const questions = quiz().questions;
    questions[2] = { ...questions[2], prompt: "   " };
    expectBadRequest(() => validateNewQuiz(quiz({ questions })), /prompt/i);
  });
});

describe("scoreAnswers (FR-A10, FR-B29: scoring happens on the server)", () => {
  const key = [
    { questionId: "q1", correctOption: 0 },
    { questionId: "q2", correctOption: 1 },
    { questionId: "q3", correctOption: 2 },
  ];

  it("counts correct answers against the server's key", () => {
    const result = scoreAnswers(key, [
      { questionId: "q1", selectedOption: 0 },
      { questionId: "q2", selectedOption: 3 },
      { questionId: "q3", selectedOption: 2 },
    ]);
    expect(result.score).toBe(2);
    expect(result.selections.get("q2")).toBe(3);
  });

  it("does not care about answer order", () => {
    const result = scoreAnswers(key, [
      { questionId: "q3", selectedOption: 2 },
      { questionId: "q1", selectedOption: 0 },
      { questionId: "q2", selectedOption: 1 },
    ]);
    expect(result.score).toBe(3);
  });

  it("ignores a forged score sent by the client", () => {
    const answers = [
      { questionId: "q1", selectedOption: 3, score: 10 },
      { questionId: "q2", selectedOption: 3 },
      { questionId: "q3", selectedOption: 3 },
    ];
    expect(scoreAnswers(key, answers).score).toBe(0);
  });

  it("rejects an answer to a question that is not in this quiz", () => {
    expectBadRequest(
      () =>
        scoreAnswers(key, [
          { questionId: "q1", selectedOption: 0 },
          { questionId: "q2", selectedOption: 1 },
          { questionId: "other-quiz-question", selectedOption: 2 },
        ]),
      /not in this quiz/,
    );
  });

  it("rejects two answers to the same question", () => {
    expectBadRequest(
      () =>
        scoreAnswers(key, [
          { questionId: "q1", selectedOption: 0 },
          { questionId: "q1", selectedOption: 0 },
          { questionId: "q3", selectedOption: 2 },
        ]),
      /more than once/,
    );
  });

  it("rejects a submission that leaves a question unanswered", () => {
    expectBadRequest(
      () => scoreAnswers(key, [{ questionId: "q1", selectedOption: 0 }]),
      /every question/,
    );
  });

  it.each([-1, 4, 1.5, "1", null])("rejects selected option %s", (selectedOption) => {
    expectBadRequest(
      () =>
        scoreAnswers(key, [
          { questionId: "q1", selectedOption: selectedOption as number },
          { questionId: "q2", selectedOption: 1 },
          { questionId: "q3", selectedOption: 2 },
        ]),
      /selected option/i,
    );
  });

  it("rejects a body that is not a list of answers", () => {
    expectBadRequest(() => scoreAnswers(key, "q1=0" as unknown as []), /list of answers/);
  });
});

describe("toDeliveredQuestion (DT-08, NFR-14: no answer key before submission)", () => {
  const row = {
    question_id: "q1",
    quiz_id: "quiz-1",
    position: 1,
    kind: "skill_quiz",
    prompt: "What does git add do?",
    options: ["Stages", "Commits", "Pushes", "Merges"],
    correct_option: 0,
    explanation: "It stages changes.",
    selected_option: null,
  };

  it("keeps only the fields the browser may see", () => {
    expect(toDeliveredQuestion(row)).toEqual({
      questionId: "q1",
      position: 1,
      kind: "skill_quiz",
      prompt: "What does git add do?",
      options: ["Stages", "Commits", "Pushes", "Merges"],
    });
  });

  it("leaves correct_index, answer and explanation out 10 times out of 10 (TC-83)", () => {
    for (let i = 0; i < 10; i += 1) {
      const fullRow = { ...row, correct_option: i % 4 };
      const json = JSON.stringify(toDeliveredQuestion(fullRow));
      expect(json).not.toMatch(/correct|answer|explanation|selected/i);
    }
  });
});
