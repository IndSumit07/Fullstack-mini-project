import { Router } from "express";
import { ContributorController } from "../controller/contributor.controller.js";
import { authenticate } from "../../../middlewares/auth.middleware.js";
import { validateBody, validateParams, validateQuery } from "../../../middlewares/validate.middleware.js";
import { authLimiter, publicLimiter } from "../../../middlewares/rateLimit.middleware.js";
import { z } from "zod";

const router = Router();
const contributorController = new ContributorController();

const queryIdSchema = z.object({ queryId: z.string().regex(/^[0-9a-fA-F]{24}$/) });

const answerSchema = z.object({
  answer: z.string().min(10, "Answer must be at least 10 characters").max(5000),
});

const leaderboardQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  expertise: z.string().max(40).optional(),
});

// Public leaderboard & badge catalog
router.get("/leaderboard", publicLimiter, validateQuery(leaderboardQuerySchema), contributorController.leaderboard);
router.get("/badges", publicLimiter, contributorController.badges);

router.use(authenticate);

router.post("/queries/:queryId/accept", authLimiter, validateParams(queryIdSchema), contributorController.accept);
router.post("/queries/:queryId/answer", authLimiter, validateParams(queryIdSchema), validateBody(answerSchema), contributorController.answer);
router.post("/queries/:queryId/skip", validateParams(queryIdSchema), contributorController.skip);
router.post("/queries/:queryId/flag", authLimiter, validateParams(queryIdSchema), contributorController.flag);
router.get("/my-responses", contributorController.myResponses);

export default router;
