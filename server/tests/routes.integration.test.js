import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

process.env.MONGO_URI ??= "mongodb://localhost:27017/faq_test";
process.env.JWT_ACCESS_SECRET ??= "test_access_secret_at_least_32_characters_long";
process.env.JWT_REFRESH_SECRET ??= "test_refresh_secret_at_least_32_characters_long";

const { default: app } = await import("../src/app.js");
const { signAccessToken } = await import("../src/utils/tokenService.js");
const { FAQService } = await import("../src/modules/faq/service/faq.service.js");
const { UserRepository } = await import("../src/modules/users/repository/user.repository.js");
const { QueryRepository } = await import("../src/modules/queries/repository/query.repository.js");
const { QueryExpiryService } = await import("../src/modules/queries/service/query.expiry.service.js");
const { Notification } = await import("../src/modules/notifications/schema/notification.schema.js");

let server;
let baseUrl;

// Save originals to restore cleanly
const origResolveQuery = FAQService.prototype.resolveQuery;
const origFindLeaderboard = UserRepository.prototype.findLeaderboard;
const origFindExperts = UserRepository.prototype.findExpertsByCategory;
const origFindById = UserRepository.prototype.findById;
const origUpdateById = UserRepository.prototype.updateById;
const origQueryCreate = QueryRepository.prototype.create;
const origQueryUpdate = QueryRepository.prototype.updateById;
const origFindOpen = QueryRepository.prototype.findOpenQueries;
const origSweep = QueryExpiryService.prototype.sweepExpiredQueries;
const origNotifInsertMany = Notification.insertMany;

before(async () => {
  FAQService.prototype.resolveQuery = async () => ({
    faq: {
      _id: "65f000000000000000000010",
      title: "How to prepare a resume for internships?",
      answer: "Use a single-column ATS-friendly template with measurable project metrics.",
      category: "resume",
      matchType: "semantic",
      vectorScore: 0.89,
    },
    matchType: "semantic",
    alternatives: [],
    embedding: [0.1, 0.2],
  });

  UserRepository.prototype.findLeaderboard = async () => ({
    contributors: [
      {
        _id: "65f000000000000000000020",
        name: "Ananya Verma",
        role: "contributor",
        reputation: 120,
        expertise: ["resume", "internship"],
        badges: [{ id: "rep_50", label: "Rising Star", tier: "silver" }],
        totalAnswers: 8,
        totalAccepted: 4,
      },
    ],
    total: 1,
  });

  UserRepository.prototype.findExpertsByCategory = async (category) =>
    category === "resume"
      ? [{ _id: "65f000000000000000000020", name: "Ananya Verma", expertise: ["resume"] }]
      : [];

  UserRepository.prototype.findById = async (id) => ({
    _id: id,
    name: "Test User",
    email: "test@gla.ac.in",
    role: "user",
    expertise: ["dsa", "resume"],
    bio: "B.Tech CSE student",
    reputation: 15,
    totalAnswers: 1,
    totalAccepted: 0,
    badges: [],
    createdAt: new Date().toISOString(),
  });

  UserRepository.prototype.updateById = async (id, updates) => ({
    _id: id,
    name: updates.name || "Test User",
    email: "test@gla.ac.in",
    role: "user",
    expertise: updates.expertise || ["dsa", "resume"],
    bio: updates.bio ?? "Updated bio",
    reputation: 15,
    totalAnswers: 1,
    totalAccepted: 0,
    badges: updates.badges || [],
    createdAt: new Date().toISOString(),
  });

  QueryRepository.prototype.create = async (data) => ({
    _id: "65f000000000000000000030",
    ...data,
    createdAt: new Date().toISOString(),
  });
  QueryRepository.prototype.updateById = async (id, data) => ({ _id: id, ...data });
  QueryRepository.prototype.findOpenQueries = async ({ matchedUserId }) => ({
    queries: [
      {
        _id: "65f000000000000000000030",
        question: "How do I tailor my resume for SDE internships?",
        category: "resume",
        status: "open",
        matchedExperts: matchedUserId ? [matchedUserId] : ["65f000000000000000000020"],
        deadline: new Date(Date.now() + 3600_000).toISOString(),
      },
    ],
    total: 1,
  });
  QueryExpiryService.prototype.sweepExpiredQueries = async () => ({ processed: 0, total: 0 });
  Notification.insertMany = async (docs) => docs;

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  FAQService.prototype.resolveQuery = origResolveQuery;
  UserRepository.prototype.findLeaderboard = origFindLeaderboard;
  UserRepository.prototype.findExpertsByCategory = origFindExperts;
  UserRepository.prototype.findById = origFindById;
  UserRepository.prototype.updateById = origUpdateById;
  QueryRepository.prototype.create = origQueryCreate;
  QueryRepository.prototype.updateById = origQueryUpdate;
  QueryRepository.prototype.findOpenQueries = origFindOpen;
  QueryExpiryService.prototype.sweepExpiredQueries = origSweep;
  Notification.insertMany = origNotifInsertMany;

  await new Promise((resolve) => server.close(resolve));
});

describe("API & SSE Integration Tests", () => {
  it("GET /health returns 200 ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
  });

  it("GET /api/v1/contributors/badges and /leaderboard return ranked contributors", async () => {
    const badgesRes = await fetch(`${baseUrl}/api/v1/contributors/badges`);
    assert.equal(badgesRes.status, 200);
    const badgesBody = await badgesRes.json();
    assert.equal(badgesBody.data.badges.length, 7);

    const lbRes = await fetch(`${baseUrl}/api/v1/contributors/leaderboard?expertise=resume`);
    assert.equal(lbRes.status, 200);
    const lbBody = await lbRes.json();
    assert.equal(lbBody.data.length, 1);
    assert.equal(lbBody.data[0].rank, 1);
    assert.equal(lbBody.data[0].acceptanceRate, 50);
  });

  it("POST /api/v1/queries/ask returns multi-turn RAG answer with citations", async () => {
    const res = await fetch(`${baseUrl}/api/v1/queries/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Should I use one column?",
        history: [{ role: "user", content: "I am fixing my internship resume." }],
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.data.aiAnswer.includes("ATS-friendly"));
    assert.equal(body.data.citedFAQs.length, 1);
    assert.equal(body.data.contextStrength.confidence, "high");
  });

  it("POST /api/v1/queries/ask/stream emits SSE metadata, token, and done events", async () => {
    const res = await fetch(`${baseUrl}/api/v1/queries/ask/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "How to improve my resume?",
        history: [],
      }),
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/event-stream/);

    const raw = await res.text();
    assert.match(raw, /event: metadata/);
    assert.match(raw, /event: token/);
    assert.match(raw, /event: done/);
    assert.match(raw, /"citedFAQs"/);
  });

  it("PATCH /api/v1/auth/profile requires auth and updates expertise + badges", async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/auth/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bio: "Hi" }),
    });
    assert.equal(unauth.status, 401);

    const token = signAccessToken({
      id: "65f000000000000000000099",
      email: "test@gla.ac.in",
      role: "user",
      name: "Test User",
    });

    const authed = await fetch(`${baseUrl}/api/v1/auth/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bio: "Preparing for SDE roles",
        expertise: ["dsa", "resume"],
      }),
    });
    assert.equal(authed.status, 200);
    const body = await authed.json();
    assert.deepEqual(body.data.user.expertise, ["dsa", "resume"]);
    assert.ok(body.data.user.badges.some((b) => b.id === "domain_specialist"));
  });

  it("POST /api/v1/queries escalates RAG query with auto-categorization & matchedExperts", async () => {
    const token = signAccessToken({
      id: "65f000000000000000000099",
      email: "test@gla.ac.in",
      role: "user",
      name: "Test User",
    });

    const res = await fetch(`${baseUrl}/api/v1/queries`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question: "How should I tailor my resume for backend internships?",
        force: true,
        escalatedFromRag: true,
        ragContextSummary: "Previous RAG output",
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.query.category, "resume");
    assert.equal(body.data.query.autoCategorized, true);
    assert.equal(body.data.query.escalatedFromRag, true);
    assert.deepEqual(body.data.query.matchedExperts, ["65f000000000000000000020"]);
  });

  it("GET /api/v1/queries/feed?matchedForMe=true accepts authenticated filter", async () => {
    const token = signAccessToken({
      id: "65f000000000000000000020",
      email: "expert@gla.ac.in",
      role: "contributor",
      name: "Ananya Verma",
    });

    const res = await fetch(`${baseUrl}/api/v1/queries/feed?matchedForMe=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].category, "resume");
  });
});
