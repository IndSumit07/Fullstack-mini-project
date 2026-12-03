import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Ensure required env vars exist before importing config-dependent modules
process.env.MONGO_URI ??= "mongodb://localhost:27017/faq_test";
process.env.JWT_ACCESS_SECRET ??= "test_access_secret_at_least_32_characters_long";
process.env.JWT_REFRESH_SECRET ??= "test_refresh_secret_at_least_32_characters_long";

const { classifyCategoryFallback, normalizeQueryCategory } = await import(
  "../src/modules/ai/service/aiValidation.service.js"
);
const { evaluateBadges, BADGE_DEFINITIONS } = await import(
  "../src/modules/contributors/service/badge.service.js"
);
const { RAGService } = await import("../src/modules/ai/service/rag.service.js");

describe("Feature 1: Auto-Categorization & Milestone Badges", () => {
  it("classifies domain-specific questions via keyword fallback", () => {
    assert.equal(classifyCategoryFallback("How do I optimize my ATS resume?"), "resume");
    assert.equal(classifyCategoryFallback("Best dynamic programming and DSA sheet?"), "dsa");
    assert.equal(classifyCategoryFallback("Tips for technical round coding interview?"), "coding-interview");
    assert.equal(classifyCategoryFallback("How to convert summer internship into PPO?"), "internship");
    assert.equal(classifyCategoryFallback("What is average CTC in campus placement?"), "placement");
    assert.equal(classifyCategoryFallback("How to ask for an off-campus referral?"), "career");
    assert.equal(classifyCategoryFallback("Where is the library building located?"), "general");
  });

  it("normalizes category aliases cleanly", () => {
    assert.equal(normalizeQueryCategory("Interview Prep"), "coding-interview");
    assert.equal(normalizeQueryCategory("Career Guidance"), "career");
    assert.equal(normalizeQueryCategory("unknown-topic"), "general");
  });

  it("evaluates milestone badges deterministically and preserves earnedAt", () => {
    const originalDate = new Date("2025-01-15T10:00:00Z");
    const user = {
      totalAnswers: 6,
      totalAccepted: 2,
      reputation: 60,
      expertise: ["dsa", "resume"],
      badges: [
        {
          id: "first_answer",
          label: "First Answer",
          description: "Submitted your first answer",
          tier: "bronze",
          earnedAt: originalDate,
        },
      ],
    };

    const { badges, newlyEarned } = evaluateBadges(user);
    const ids = badges.map((b) => b.id);

    assert.ok(ids.includes("first_answer"));
    assert.ok(ids.includes("helpful_5"));
    assert.ok(ids.includes("accepted_1"));
    assert.ok(ids.includes("rep_50"));
    assert.ok(ids.includes("domain_specialist"));
    assert.ok(!ids.includes("rep_150"));
    assert.ok(!ids.includes("accepted_5"));

    const preserved = badges.find((b) => b.id === "first_answer");
    assert.equal(preserved.earnedAt.toISOString(), originalDate.toISOString());
    assert.equal(newlyEarned.length, 4);
    assert.equal(BADGE_DEFINITIONS.length, 7);
  });
});

describe("Feature 3: Multi-Turn Streaming RAG Service", () => {
  it("builds structured citations and evaluates context strength", () => {
    const rag = new RAGService();
    const faqs = [
      {
        _id: "65f000000000000000000001",
        title: "How to prepare a SWE internship resume?",
        answer: "Keep it one page with quantified project impact.",
        category: "resume",
        matchType: "semantic",
        isBest: true,
        vectorScore: 0.8642,
      },
    ];

    const citations = rag.buildCitations(faqs);
    assert.equal(citations.length, 1);
    assert.equal(citations[0].ref, "FAQ 1");
    assert.equal(citations[0].score, 0.864);
    assert.equal(citations[0].category, "resume");

    const strong = rag.evaluateContextStrength(faqs);
    assert.equal(strong.hasStrongContext, true);
    assert.equal(strong.needsEscalation, false);
    assert.equal(strong.confidence, "high");

    const empty = rag.evaluateContextStrength([]);
    assert.equal(empty.hasStrongContext, false);
    assert.equal(empty.needsEscalation, true);
    assert.equal(empty.confidence, "none");
  });

  it("streams fallback answer chunks when external LLM key is absent", async () => {
    const rag = new RAGService();
    const faqs = [
      {
        _id: "65f000000000000000000002",
        title: "DSA roadmap",
        answer: "Practice arrays, trees, graphs, and dynamic programming consistently.",
        category: "dsa",
        matchType: "text",
        isBest: true,
      },
    ];

    const chunks = [];
    for await (const chunk of rag.streamAnswer("What should I study?", faqs, [
      { role: "user", content: "I am preparing for placements." },
    ])) {
      chunks.push(chunk);
    }

    const fullText = chunks.join("");
    assert.ok(chunks.length >= 1);
    assert.match(fullText, /Practice arrays/);
    assert.match(fullText, /\[FAQ 1\]/);
  });
});
