import {
  QueryRepository,
  ContributorResponseRepository,
} from "../repository/query.repository.js";
import { FAQService } from "../../faq/service/faq.service.js";
import { EmbeddingService } from "../../ai/service/embedding.service.js";
import {
  AIValidationService,
  classifyCategoryFallback,
  normalizeQueryCategory,
} from "../../ai/service/aiValidation.service.js";
import { RAGService } from "../../ai/service/rag.service.js";
import { QueryExpiryService } from "./query.expiry.service.js";
import { UserRepository } from "../../users/repository/user.repository.js";
import { Notification } from "../../notifications/schema/notification.schema.js";
import { deadlineQueue } from "../../queues/deadline.queue.js";
import {
  buildPagination,
  buildSortStage,
  buildPaginationMeta,
} from "../../../utils/pagination.js";
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} from "../../../utils/errors.js";
import { env } from "../../../configs/env.config.js";
import { getIO } from "../../../configs/socket.config.js";
import { SOCKET_EVENTS } from "../../realtime/constants/events.js";
import { logger } from "../../../utils/logger.js";

const queryRepo = new QueryRepository();
const responseRepo = new ContributorResponseRepository();
const queryExpiryService = new QueryExpiryService();
const userRepo = new UserRepository();

export class QueryService {
  #faqService;
  #embeddingService;
  #aiValidationService;
  #ragService;

  constructor() {
    this.#faqService = new FAQService();
    this.#embeddingService = new EmbeddingService();
    this.#aiValidationService = new AIValidationService();
    this.#ragService = new RAGService();
  }

  /**
   * Builds a standalone retrieval query using recent user turns for multi-turn follow-ups.
   */
  #buildRetrievalQuery(question, history = []) {
    if (!Array.isArray(history) || history.length === 0) return question;
    const recentUserTurn = [...history]
      .reverse()
      .find((t) => t?.role === "user" && typeof t.content === "string" && t.content.trim());
    if (!recentUserTurn || question.trim().length >= 45) return question;
    return `${recentUserTurn.content.trim()} ${question.trim()}`.slice(0, 600);
  }

  /**
   * Retrieves context FAQs, structured citations, and strength evaluation.
   */
  async prepareRagContext(question, history = []) {
    const retrievalText = this.#buildRetrievalQuery(question, history);
    const resolution = await this.#faqService.resolveQuery(retrievalText);

    const relatedFAQs = [];
    if (resolution.faq) {
      relatedFAQs.push({ ...resolution.faq, isBest: true });
    }
    if (resolution.alternatives?.length) {
      relatedFAQs.push(
        ...resolution.alternatives.map((f) => ({ ...f, isBest: false })),
      );
    }

    const citedFAQs = this.#ragService.buildCitations(relatedFAQs);
    const contextStrength = this.#ragService.evaluateContextStrength(relatedFAQs);
    const suggestedCategory =
      relatedFAQs[0]?.category || classifyCategoryFallback(retrievalText);

    return { relatedFAQs, citedFAQs, contextStrength, suggestedCategory };
  }

  /**
   * RAG-powered ask flow (non-streaming, supports multi-turn history):
   * Returns { aiAnswer, relatedFAQs, citedFAQs, contextStrength, suggestedCategory }
   */
  async askQuery(question, history = []) {
    const { relatedFAQs, citedFAQs, contextStrength, suggestedCategory } =
      await this.prepareRagContext(question, history);

    let aiAnswer = null;
    try {
      aiAnswer = await this.#ragService.generateAnswer(question, relatedFAQs, history);
    } catch (err) {
      logger.warn({ msg: "RAG generation failed, continuing without AI answer", err: err.message });
    }

    return { aiAnswer, relatedFAQs, citedFAQs, contextStrength, suggestedCategory };
  }

  /**
   * Streams RAG answer tokens after returning retrieved context & citations.
   */
  async streamAskQuery(question, history = []) {
    const context = await this.prepareRagContext(question, history);
    const stream = this.#ragService.streamAnswer(question, context.relatedFAQs, history);
    return { ...context, stream };
  }

  async submit(question, creatorId, force = false, options = {}) {
    // Step 1: Try to resolve from existing FAQs unless forced
    let resolution = { faq: null };
    if (!force) {
      resolution = await this.#faqService.resolveQuery(question);
      if (resolution.faq) {
        return { resolved: true, resolution };
      }
    }

    // Step 2: Validate relevance & auto-categorize question
    const validation = await this.#aiValidationService.validateRelevance(question);
    if (!validation.relevant && validation.confidence >= 0.75) {
      throw new BadRequestError(
        validation.reason || "Question is outside the supported internship & career domains",
      );
    }

    const explicitCategory = options.category
      ? normalizeQueryCategory(options.category)
      : null;
    const category =
      explicitCategory && explicitCategory !== "general"
        ? explicitCategory
        : validation.category || "general";

    // Step 3: Generate embedding for the query (graceful fallback if unavailable)
    let embedding = resolution.embedding || [];
    if (!embedding.length) {
      try {
        embedding = await this.#embeddingService.embed(question, "retrieval.query");
      } catch (err) {
        logger.warn({ msg: "Query embedding unavailable during submit", err: err.message });
        embedding = [];
      }
    }

    // Step 4: Find expertise-matched contributors for routing
    const matchedExperts = await userRepo.findExpertsByCategory(category, {
      excludeUserId: creatorId,
    });
    const matchedExpertIds = matchedExperts.map((expert) => expert._id);

    // Step 5: Calculate deadline
    // Use ms arithmetic — setHours() truncates decimals (e.g. 0.1h → 0h)
    const deadlineMs = env.QUERY_DEADLINE_HOURS * 60 * 60 * 1000;
    const deadline = new Date(Date.now() + deadlineMs);

    // Step 6: Persist the query
    const query = await queryRepo.create({
      question,
      category,
      status: "open",
      deadline,
      embedding,
      creator: creatorId,
      aiValidated: true,
      aiConfidence: validation.confidence,
      aiRelevanceScore: validation.confidence,
      autoCategorized: true,
      matchedExperts: matchedExpertIds,
      escalatedFromRag: Boolean(options.escalatedFromRag),
      ragContextSummary: options.ragContextSummary || null,
    });

    // Step 7: Schedule deadline processing job
    const job = await deadlineQueue.add(
      "process-deadline",
      { queryId: query._id.toString() },
      {
        delay: env.QUERY_DEADLINE_HOURS * 60 * 60 * 1000,
        jobId: `deadline_${query._id}`,
      },
    );

    await queryRepo.updateById(query._id, { deadlineJobId: job.id });

    // Step 8: Notify matched experts in DB + realtime socket
    if (matchedExperts.length > 0) {
      const expertMessage = `New ${category} query matching your expertise: "${question.slice(0, 90)}"`;
      try {
        await Notification.insertMany(
          matchedExpertIds.map((recipient) => ({
            recipient,
            type: "expert_match",
            message: expertMessage,
            metadata: { queryId: query._id },
          })),
        );
      } catch (notifErr) {
        logger.warn({ msg: "Failed to persist expert match notifications", err: notifErr.message });
      }
    }

    // Step 9: Publish to realtime contributor feed & expert rooms
    try {
      const io = getIO();
      const eventPayload = {
        queryId: query._id,
        question: query.question,
        category: query.category,
        autoCategorized: query.autoCategorized,
        matchedExperts: matchedExpertIds.map((id) => id.toString()),
        escalatedFromRag: query.escalatedFromRag,
        deadline: query.deadline,
        createdAt: query.createdAt,
        creator: query.creator,
      };

      io.to("feed:contributors").emit(SOCKET_EVENTS.NEW_QUERY, eventPayload);

      for (const expertId of matchedExpertIds) {
        io.to(`user:${expertId.toString()}`).emit(SOCKET_EVENTS.EXPERT_MATCHED_QUERY, {
          ...eventPayload,
          type: "expert_match",
          message: `New ${category} question matches your expertise!`,
        });
      }
    } catch (socketErr) {
      logger.warn({
        msg: "Could not emit new query event",
        err: socketErr.message,
      });
    }

    logger.info({
      msg: "Query submitted",
      queryId: query._id,
      creatorId,
      category,
      matchedExpertsCount: matchedExpertIds.length,
    });
    return { resolved: false, query };
  }

  async getById(id) {
    const query = await queryRepo.findById(id);
    if (!query) throw new NotFoundError("Query");
    return query;
  }

  async deleteMyQuery(queryId, creatorId) {
    const query = await queryRepo.findById(queryId);
    if (!query) throw new NotFoundError("Query");

    const ownerId = (query.creator?._id || query.creator)?.toString();
    if (ownerId !== creatorId) {
      throw new ForbiddenError(
        "You do not have permission to delete this query",
      );
    }

    if (["processing", "completed"].includes(query.status)) {
      throw new BadRequestError(
        "This query cannot be deleted at its current stage",
      );
    }

    if (query.deadlineJobId) {
      try {
        await deadlineQueue.remove(query.deadlineJobId);
      } catch (err) {
        logger.warn({
          msg: "Failed to remove deadline job",
          err: err.message,
          jobId: query.deadlineJobId,
        });
      }
    }

    await responseRepo.deleteByQuery(queryId);
    await queryRepo.deleteById(queryId);

    logger.info({ msg: "Query deleted", queryId, creatorId });
    return { deleted: true };
  }

  async getOpenFeed(params) {
    await queryExpiryService.sweepExpiredQueries();
    const { page, limit, skip } = buildPagination(params.page, params.limit);
    const { queries, total } = await queryRepo.findOpenQueries({
      page,
      limit,
      skip,
      category: params.category,
      matchedUserId: params.matchedForMe ? params.userId : undefined,
    });
    return { queries, pagination: buildPaginationMeta(total, page, limit) };
  }

  async getMyQueries(creatorId, params) {
    const { page, limit, skip } = buildPagination(params.page, params.limit);
    const { queries, total } = await queryRepo.findByCreator(creatorId, {
      skip,
      limit,
    });
    return { queries, pagination: buildPaginationMeta(total, page, limit) };
  }

  async getResponses(queryId) {
    const query = await queryRepo.findById(queryId);
    if (!query) throw new NotFoundError("Query");
    return responseRepo.findByQuery(queryId);
  }

  async getAll(params) {
    const { page, limit, skip } = buildPagination(params.page, params.limit);
    const sort = buildSortStage(params.sortBy, [
      "createdAt",
      "deadline",
      "responseCount",
    ]);
    const filter = {};
    if (params.status) filter.status = params.status;
    if (params.category) filter.category = params.category;
    const { queries, total } = await queryRepo.findAll({
      page,
      limit,
      skip,
      sort,
      filter,
    });
    return { queries, pagination: buildPaginationMeta(total, page, limit) };
  }

  async getStats() {
    return queryRepo.getStats();
  }
}
