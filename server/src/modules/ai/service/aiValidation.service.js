import { getAIProvider } from "../providers/provider.factory.js";
import { aiConfig } from "../../../configs/ai.config.js";
import { logger } from "../../../utils/logger.js";

const VALID_QUERY_CATEGORIES = new Set([
  "internship",
  "placement",
  "resume",
  "dsa",
  "coding-interview",
  "career",
  "general",
]);

const CATEGORY_ALIASES = new Map([
  ["career guidance", "career"],
  ["career-guidance", "career"],
  ["job search", "career"],
  ["job-search", "career"],
  ["interview prep", "coding-interview"],
  ["interview-prep", "coding-interview"],
]);

export const normalizeQueryCategory = (value) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  if (!normalized) return "general";
  if (VALID_QUERY_CATEGORIES.has(normalized)) return normalized;
  if (CATEGORY_ALIASES.has(normalized)) return CATEGORY_ALIASES.get(normalized);

  const compact = normalized.replace(/\s+/g, "-");
  if (VALID_QUERY_CATEGORIES.has(compact)) return compact;
  if (CATEGORY_ALIASES.has(compact)) return CATEGORY_ALIASES.get(compact);

  return "general";
};

const KEYWORD_CATEGORY_RULES = [
  { category: "resume", patterns: [/\bresume\b/i, /\bcv\b/i, /\bats\b/i, /\bcover letter\b/i, /\bportfolio\b/i] },
  { category: "dsa", patterns: [/\bdsa\b/i, /\bleetcode\b/i, /\bdynamic programming\b/i, /\bgraph\b/i, /\btree\b/i, /\balgorithm/i, /\bdata structure/i, /\blinked list\b/i, /\bbinary search\b/i] },
  { category: "coding-interview", patterns: [/\binterview\b/i, /\bsystem design\b/i, /\bhr round\b/i, /\btechnical round\b/i, /\bmock\b/i, /\boa\b/i, /\bonline assessment\b/i] },
  { category: "internship", patterns: [/\binternship\b/i, /\bintern\b/i, /\bstipend\b/i, /\bsummer\b/i, /\bppo\b/i] },
  { category: "placement", patterns: [/\bplacement\b/i, /\bon-campus\b/i, /\bcampus drive\b/i, /\bctc\b/i, /\bpackage\b/i, /\bfte\b/i] },
  { category: "career", patterns: [/\bcareer\b/i, /\bjob\b/i, /\boff-campus\b/i, /\blinkedin\b/i, /\breferral\b/i, /\bswitch\b/i, /\bfull[- ]time\b/i] },
];

/**
 * Deterministic keyword fallback classifier when AI is unavailable or returns "general".
 */
export const classifyCategoryFallback = (question) => {
  const text = String(question || "");
  for (const rule of KEYWORD_CATEGORY_RULES) {
    if (rule.patterns.some((rx) => rx.test(text))) {
      return rule.category;
    }
  }
  return "general";
};

export const sanitizeAiGeneratedText = (value) => {
  if (value === null || value === undefined) return "";

  return String(value)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const VALIDATION_SYSTEM_PROMPT = `You are an intelligent content moderator for an internship and career Q&A platform.

Your task is to classify whether a user's question is RELEVANT or IRRELEVANT to the platform's allowed domains.

Allowed domains:
${aiConfig.allowedDomains.map((d) => `- ${d}`).join("\n")}

Rules:
1. Answer ONLY with a JSON object: { "relevant": true/false, "confidence": 0.0-1.0, "reason": "brief explanation", "category": "domain category" }
2. Be generous — borderline cases should be marked relevant.
3. Completely off-topic questions (gaming, cooking, relationships, medical) should be marked irrelevant.
4. Return valid JSON only, no markdown.`;

const SUMMARIZATION_SYSTEM_PROMPT = `You are an expert technical writer specializing in internship and career guidance.

Your task is to synthesize multiple contributor answers into a single, clear, authoritative FAQ answer.

Rules:
1. Remove duplicate information.
2. Preserve unique insights from different contributors.
3. Write in clear, professional language.
4. Be concise but comprehensive.
5. Format with proper structure if needed.
6. Return only the final synthesized answer text.`;

const FAQ_DRAFT_SYSTEM_PROMPT = `You are an expert FAQ curator for an internship and career guidance platform.

Given a question and a synthesized answer, create a polished FAQ entry.

Return ONLY valid JSON with this structure:
{
  "title": "Well-phrased FAQ question title",
  "answer": "Comprehensive, well-formatted answer",
  "category": "internship|placement|resume|dsa|coding-interview|career",
  "tags": ["tag1", "tag2", "tag3"]
}`;

export class AIValidationService {
  #provider = null;

  #getProviderSafe() {
    if (this.#provider) return this.#provider;
    try {
      this.#provider = getAIProvider();
      return this.#provider;
    } catch (err) {
      logger.warn({ msg: "AI provider unavailable for validation", err: err.message });
      return null;
    }
  }

  /**
   * Validates whether a question is relevant to allowed domains and classifies its category.
   * @returns {{ relevant: boolean, confidence: number, reason: string, category: string }}
   */
  async validateRelevance(question) {
    const fallbackCategory = classifyCategoryFallback(question);
    try {
      const provider = this.#getProviderSafe();
      if (!provider) {
        return {
          relevant: true,
          confidence: 0.65,
          reason: "Classified via domain keywords",
          category: fallbackCategory,
        };
      }

      const raw = await provider.generateText(
        VALIDATION_SYSTEM_PROMPT,
        `Question: "${question}"`,
      );

      const cleaned = raw
        .trim()
        .replace(/```json|```/g, "")
        .trim();
      const result = JSON.parse(cleaned);
      const aiCategory = normalizeQueryCategory(result.category);

      logger.debug({
        msg: "Relevance validation",
        question: question.slice(0, 80),
        result,
      });

      return {
        relevant: Boolean(result.relevant),
        confidence: parseFloat(result.confidence) || 0,
        reason: result.reason || "",
        category: aiCategory === "general" ? fallbackCategory : aiCategory,
      };
    } catch (err) {
      logger.warn({
        msg: "Relevance validation failed, defaulting to relevant",
        err: err.message,
      });
      // Fail open — don't block users on AI failures
      return {
        relevant: true,
        confidence: 0.5,
        reason: "Validation unavailable",
        category: fallbackCategory,
      };
    }
  }

  /**
   * Summarizes multiple contributor answers into a single coherent answer.
   * @param {string} question
   * @param {string[]} answers
   * @returns {Promise<string>}
   */
  async summarizeAnswers(question, answers) {
    const provider = this.#getProviderSafe();
    if (!provider) {
      return sanitizeAiGeneratedText(answers[0] || "");
    }

    const answersText = answers
      .map((a, i) => `Contributor ${i + 1}: ${a}`)
      .join("\n\n");

    const userMessage = `Question: "${question}"\n\nContributor Answers:\n${answersText}`;

    const summary = await provider.generateText(
      SUMMARIZATION_SYSTEM_PROMPT,
      userMessage,
    );

    return sanitizeAiGeneratedText(summary);
  }

  /**
   * Drafts a polished FAQ entry from a question and synthesized answer.
   * @returns {{ title, answer, category, tags }}
   */
  async draftFAQ(question, synthesizedAnswer) {
    try {
      const provider = this.#getProviderSafe();
      if (!provider) {
        return {
          title: question,
          answer: sanitizeAiGeneratedText(synthesizedAnswer),
          category: classifyCategoryFallback(question),
          tags: [],
        };
      }
      const userMessage = `Question: "${question}"\n\nSynthesized Answer: "${synthesizedAnswer}"`;
      const raw = await provider.generateText(
        FAQ_DRAFT_SYSTEM_PROMPT,
        userMessage,
      );
      const cleaned = raw
        .trim()
        .replace(/```json|```/g, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      return {
        ...parsed,
        title: sanitizeAiGeneratedText(parsed.title),
        answer: sanitizeAiGeneratedText(parsed.answer),
      };
    } catch (err) {
      logger.warn({ msg: "FAQ drafting failed", err: err.message });
      // Fallback draft
      return {
        title: question,
        answer: sanitizeAiGeneratedText(synthesizedAnswer),
        category: "general",
        tags: [],
      };
    }
  }
}
