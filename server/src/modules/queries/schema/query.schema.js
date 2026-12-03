import mongoose from "mongoose";
import { env } from "../../../configs/env.config.js";

const querySchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, "Question is required"],
      trim: true,
      minlength: [10, "Question must be at least 10 characters"],
      maxlength: [1000, "Question cannot exceed 1000 characters"],
    },
    category: {
      type: String,
      enum: ["internship", "placement", "resume", "dsa", "coding-interview", "career", "general"],
      default: "general",
    },
    status: {
      type: String,
      enum: ["pending", "open", "in-progress", "processing", "completed", "rejected", "expired", "admin-review", "flagged", "admin-deleted"],
      default: "pending",
    },
    deadline: {
      type: Date,
      required: true,
    },
    embedding: {
      type: [Number],
      select: false,
    },
    creator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    aiValidated: {
      type: Boolean,
      default: false,
    },
    aiRelevanceScore: {
      type: Number,
      default: 0,
    },
    aiRejectionReason: {
      type: String,
      default: null,
    },
    autoCategorized: {
      type: Boolean,
      default: false,
    },
    aiConfidence: {
      type: Number,
      default: 0,
    },
    matchedExperts: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    }],
    escalatedFromRag: {
      type: Boolean,
      default: false,
    },
    ragContextSummary: {
      type: String,
      default: null,
      maxlength: [2000, "RAG context summary cannot exceed 2000 characters"],
    },
    acceptedContributors: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    }],
    responseCount: {
      type: Number,
      default: 0,
    },
    deadlineJobId: {
      type: String,
      default: null,
    },
    processingStartedAt: {
      type: Date,
    },
    faqGenerated: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FAQ",
      default: null,
    },
    resolvedAnswer: {
      type: String,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    aiSynthesizedAnswer: {
      type: String,
      default: null,
    },
    aiSummaryUsed: {
      type: Boolean,
      default: false,
    },
    flaggedBy: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    }],
    flagCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret) => { delete ret.__v; delete ret.embedding; return ret; },
    },
  }
);

querySchema.index({ status: 1, deadline: 1 });
querySchema.index({ creator: 1, createdAt: -1 });
querySchema.index({ category: 1, status: 1 });
querySchema.index({ matchedExperts: 1, status: 1 });
querySchema.index({ createdAt: -1 });

export const Query = mongoose.model("Query", querySchema);

// ─── Contributor Response Schema ──────────────────────────────────────────────

const contributorResponseSchema = new mongoose.Schema(
  {
    query: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Query",
      required: true,
    },
    contributor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    answer: {
      type: String,
      trim: true,
      minlength: [10, "Answer must be at least 10 characters"],
      maxlength: [5000, "Answer cannot exceed 5000 characters"],
    },
    skipped: {
      type: Boolean,
      default: false,
    },
    accepted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret) => { delete ret.__v; return ret; },
    },
  }
);

contributorResponseSchema.index({ query: 1, contributor: 1 }, { unique: true });
contributorResponseSchema.index({ query: 1, skipped: 1 });

export const ContributorResponse = mongoose.model("ContributorResponse", contributorResponseSchema);
