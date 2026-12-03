import OpenAI from "openai";
import { aiConfig } from "../../../configs/ai.config.js";
import { getAIProvider } from "../providers/provider.factory.js";
import { logger } from "../../../utils/logger.js";

const RAG_SYSTEM_PROMPT = `You are a helpful AI assistant for an internship and career guidance platform.

You will be given a user's question, optional recent conversation history, and a set of relevant FAQ entries retrieved from our knowledge base.

Your task is to synthesize a clear, accurate, and helpful answer based ONLY on the retrieved FAQ context and prior conversation provided.

FORMATTING RULES — strictly follow these:
1. Write in plain text only. No markdown whatsoever.
2. Do NOT use asterisks (*), double asterisks (**), underscores (_), pound signs (#), backticks (\`), tildes (~), or any other markdown syntax.
3. Do NOT bold, italicize, or use any special formatting characters.
4. Use plain numbered lists (1. 2. 3.) or plain dashes (-) for bullet points if needed.
5. No code blocks, no JSON, no headers.

CONTENT RULES:
6. Base your answer strictly on the provided FAQ context — do not fabricate information.
7. When referencing facts from a retrieved entry, cite it inline like [FAQ 1] or [FAQ 2].
8. If the context is insufficient, say so honestly and suggest escalating the question to expert contributors.
9. Write in a friendly, professional tone suitable for students and job seekers.
10. Keep the answer concise but comprehensive (150-350 words).
11. Start directly with the answer, do not repeat the question.`;

export const stripMarkdown = (raw) =>
  String(raw || "")
    .replace(/\*\*/g, "")
    .replace(/\*/g, "")
    .replace(/_{1,2}/g, "")
    .replace(/~~([^~]*)~~/g, "$1")
    .replace(/`{1,3}[^`]*`{1,3}/g, (m) => m.replace(/`/g, ""))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/^>\s+/gm, "");

/**
 * RAG (Retrieval-Augmented Generation) Service
 * Generates multi-turn, citation-backed AI answers grounded in retrieved FAQ context.
 */
export class RAGService {
  #client = null;

  #getGroqClient() {
    if (this.#client) return this.#client;
    if (!aiConfig.groq.apiKey) return null;

    this.#client = new OpenAI({
      apiKey: aiConfig.groq.apiKey,
      baseURL: aiConfig.groq.baseUrl || "https://api.groq.com/openai/v1",
    });
    return this.#client;
  }

  #getFallbackProvider() {
    try {
      return getAIProvider();
    } catch {
      return null;
    }
  }

  /**
   * Formats retrieved FAQs into structured citation objects for the client UI.
   */
  buildCitations(faqs = []) {
    return faqs.map((faq, index) => ({
      ref: `FAQ ${index + 1}`,
      id: (faq._id || faq.id || "").toString(),
      title: faq.title,
      category: faq.category || "general",
      matchType: faq.matchType || "semantic",
      isBest: Boolean(faq.isBest),
      score:
        typeof faq.vectorScore === "number"
          ? Number(faq.vectorScore.toFixed(3))
          : typeof faq.score === "number"
            ? Number(faq.score.toFixed(3))
            : null,
      excerpt: String(faq.answer || "").slice(0, 220),
    }));
  }

  /**
   * Evaluates whether retrieved context is strong enough or warrants contributor escalation.
   */
  evaluateContextStrength(faqs = []) {
    if (!faqs.length) {
      return { hasStrongContext: false, needsEscalation: true, confidence: "none" };
    }
    const top = faqs[0];
    if (top.matchType === "exact" || (typeof top.vectorScore === "number" && top.vectorScore >= 0.78)) {
      return { hasStrongContext: true, needsEscalation: false, confidence: "high" };
    }
    return { hasStrongContext: true, needsEscalation: false, confidence: "medium" };
  }

  #normalizeHistory(history = []) {
    if (!Array.isArray(history)) return [];
    return history
      .filter(
        (turn) =>
          turn &&
          (turn.role === "user" || turn.role === "assistant") &&
          typeof turn.content === "string" &&
          turn.content.trim().length > 0,
      )
      .slice(-6)
      .map((turn) => ({
        role: turn.role,
        content: turn.content.trim().slice(0, 1200),
      }));
  }

  #buildMessages(question, faqs, history = []) {
    const contextBlock =
      faqs.length > 0
        ? faqs
            .map(
              (faq, i) =>
                `[FAQ ${i + 1}] (Category: ${faq.category || "general"})\nTitle: ${faq.title}\nAnswer: ${faq.answer}`,
            )
            .join("\n\n---\n\n")
        : "No directly matching FAQ entries were found in our knowledge base.";

    const normalizedHistory = this.#normalizeHistory(history);
    const userMessage = `User Question: "${question}"

Retrieved FAQ Context:
${contextBlock}

Please provide a helpful answer based on the above context and conversation history.`;

    return [
      { role: "system", content: RAG_SYSTEM_PROMPT },
      ...normalizedHistory,
      { role: "user", content: userMessage },
    ];
  }

  #buildLocalFallbackAnswer(question, faqs = []) {
    if (!faqs.length) {
      return "I could not find an existing FAQ matching your question in our knowledge base. Please escalate this question to our expert contributors so they can provide a verified answer.";
    }
    const top = faqs[0];
    const extra =
      faqs.length > 1
        ? ` You can also review ${faqs.length - 1} related FAQ(s) listed in the sources below.`
        : "";
    return `${stripMarkdown(top.answer).trim()} [FAQ 1]${extra}`;
  }

  /**
   * Generates a complete RAG answer (non-streaming).
   */
  async generateAnswer(question, faqs, history = []) {
    const messages = this.#buildMessages(question, faqs, history);
    const groqClient = this.#getGroqClient();

    try {
      if (groqClient) {
        const response = await groqClient.chat.completions.create({
          model: aiConfig.groq.chatModel,
          temperature: 0.3,
          max_tokens: 650,
          messages,
        });
        const answer = stripMarkdown(response.choices[0]?.message?.content || "").trim();
        logger.debug({
          msg: "RAG answer generated via Groq",
          question: question.slice(0, 80),
          contextFAQs: faqs.length,
          historyTurns: messages.length - 2,
        });
        return answer || this.#buildLocalFallbackAnswer(question, faqs);
      }

      const fallbackProvider = this.#getFallbackProvider();
      if (fallbackProvider) {
        const promptBody = messages
          .slice(1)
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join("\n\n");
        const raw = await fallbackProvider.generateText(RAG_SYSTEM_PROMPT, promptBody);
        return stripMarkdown(raw).trim() || this.#buildLocalFallbackAnswer(question, faqs);
      }

      return this.#buildLocalFallbackAnswer(question, faqs);
    } catch (err) {
      logger.warn({ msg: "RAG generation failed, using context fallback", err: err.message });
      return this.#buildLocalFallbackAnswer(question, faqs);
    }
  }

  /**
   * Async generator streaming RAG tokens for Server-Sent Events (SSE).
   */
  async *streamAnswer(question, faqs, history = []) {
    const messages = this.#buildMessages(question, faqs, history);
    const groqClient = this.#getGroqClient();

    if (groqClient) {
      try {
        const stream = await groqClient.chat.completions.create({
          model: aiConfig.groq.chatModel,
          temperature: 0.3,
          max_tokens: 650,
          stream: true,
          messages,
        });

        let emittedAny = false;
        for await (const chunk of stream) {
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            emittedAny = true;
            yield delta.replace(/[*_`~#]/g, "");
          }
        }
        if (emittedAny) return;
      } catch (err) {
        logger.warn({ msg: "Groq streaming failed, falling back to buffered stream", err: err.message });
      }
    }

    // Fallback: generate full answer (via active provider or FAQ synthesis) and stream smoothly
    const fullText = await this.generateAnswer(question, faqs, history);
    const words = fullText.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 3) {
      yield words.slice(i, i + 3).join("");
    }
  }
}
