import { QueryService } from "../service/query.service.js";
import { ApiResponse } from "../../../utils/apiResponse.js";
import { asyncHandler } from "../../../utils/asyncHandler.js";
import { ForbiddenError } from "../../../utils/errors.js";

const queryService = new QueryService();

export class QueryController {
  askQuery = asyncHandler(async (req, res) => {
    const { question, history = [] } = req.body;
    const result = await queryService.askQuery(question, history);
    return ApiResponse.success(res, {
      aiAnswer: result.aiAnswer,
      relatedFAQs: result.relatedFAQs,
      citedFAQs: result.citedFAQs,
      contextStrength: result.contextStrength,
      suggestedCategory: result.suggestedCategory,
    }, "AI answer generated");
  });

  askQueryStream = asyncHandler(async (req, res) => {
    const { question, history = [] } = req.body;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let closed = false;
    req.on("close", () => {
      closed = true;
    });

    const sendEvent = (event, data) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const {
        relatedFAQs,
        citedFAQs,
        contextStrength,
        suggestedCategory,
        stream,
      } = await queryService.streamAskQuery(question, history);

      sendEvent("metadata", {
        relatedFAQs,
        citedFAQs,
        contextStrength,
        suggestedCategory,
      });

      let fullText = "";
      for await (const token of stream) {
        if (closed) break;
        fullText += token;
        sendEvent("token", { token });
      }

      sendEvent("done", {
        aiAnswer: fullText.trim(),
        citedFAQs,
        contextStrength,
        suggestedCategory,
      });
    } catch (err) {
      sendEvent("error", { message: err.message || "Streaming failed" });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  submit = asyncHandler(async (req, res) => {
    if (req.user?.role === "admin") {
      throw new ForbiddenError("Administrators are not permitted to submit queries");
    }
    const { question, force, category, escalatedFromRag, ragContextSummary } = req.body;
    const result = await queryService.submit(question, req.user.id, force, {
      category,
      escalatedFromRag,
      ragContextSummary,
    });
    if (result.resolved) {
      return ApiResponse.success(
        res,
        result.resolution,
        "Found an existing answer",
      );
    }
    return ApiResponse.created(
      res,
      { query: result.query },
      "Query submitted to contributor pool",
    );
  });

  getById = asyncHandler(async (req, res) => {
    const query = await queryService.getById(req.params.id);
    return ApiResponse.success(res, { query });
  });

  getFeed = asyncHandler(async (req, res) => {
    const result = await queryService.getOpenFeed({
      ...req.query,
      userId: req.user?.id,
    });
    return ApiResponse.paginated(res, result.queries, result.pagination);
  });

  getMyQueries = asyncHandler(async (req, res) => {
    const result = await queryService.getMyQueries(req.user.id, req.query);
    return ApiResponse.paginated(res, result.queries, result.pagination);
  });

  getResponses = asyncHandler(async (req, res) => {
    const responses = await queryService.getResponses(req.params.id);
    return ApiResponse.success(res, { responses });
  });

  deleteMyQuery = asyncHandler(async (req, res) => {
    const result = await queryService.deleteMyQuery(req.params.id, req.user.id);
    return ApiResponse.success(res, result, "Query deleted");
  });

  getAll = asyncHandler(async (req, res) => {
    const result = await queryService.getAll(req.query);
    return ApiResponse.paginated(res, result.queries, result.pagination);
  });

  getStats = asyncHandler(async (req, res) => {
    const stats = await queryService.getStats();
    return ApiResponse.success(res, { stats });
  });
}
