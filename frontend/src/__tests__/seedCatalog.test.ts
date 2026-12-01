import test from "node:test";
import assert from "node:assert/strict";
import {
  buildInitialQuestionBank,
  dedupeEvaluationsByRoll,
  drawRandomQuestions,
} from "../data/seedCatalog.js";

test("buildInitialQuestionBank produces 96 unique questions with valid answer indices", () => {
  const bank = buildInitialQuestionBank();
  assert.equal(bank.length, 96);
  const ids = new Set(bank.map((q) => q.id));
  assert.equal(ids.size, 96);

  for (const q of bank) {
    assert.ok(q.options.length >= 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }
});

test("drawRandomQuestions returns requested count without duplicates", () => {
  const bank = buildInitialQuestionBank().filter((q) => q.domain === "DATA_SCIENCE" && q.track === "INTERNSHIP");
  const drawn = drawRandomQuestions(bank, 15);
  assert.equal(drawn.length, 15);
  assert.equal(new Set(drawn.map((q) => q.id)).size, 15);
});

test("dedupeEvaluationsByRoll purges legacy demo rolls and keeps first entry per student roll", () => {
  const deduped = dedupeEvaluationsByRoll([
    {
      id: "1",
      studentRoll: "22F3001842",
      examinerEmail: "ex@iitm.ac.in",
      skillsets: [],
      programmingRating: 4,
      dataScienceRating: 4,
      communicationRating: 4,
      isPlacementReady: true,
      performingExceptionallyGood: false,
      remedialTasks: [],
      notes: "",
      evaluatedAt: "2026-11-01",
    },
    {
      id: "2",
      studentRoll: "22f3001234",
      examinerEmail: "ex@iitm.ac.in",
      skillsets: ["Python"],
      programmingRating: 5,
      dataScienceRating: 5,
      communicationRating: 5,
      isPlacementReady: true,
      performingExceptionallyGood: true,
      remedialTasks: [],
      notes: "First",
      evaluatedAt: "2026-11-02",
    },
    {
      id: "3",
      studentRoll: "22F3001234",
      examinerEmail: "ex@iitm.ac.in",
      skillsets: ["Python"],
      programmingRating: 3,
      dataScienceRating: 3,
      communicationRating: 3,
      isPlacementReady: false,
      performingExceptionallyGood: false,
      remedialTasks: [],
      notes: "Duplicate",
      evaluatedAt: "2026-11-03",
    },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, "2");
});
