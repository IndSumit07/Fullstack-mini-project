import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { queryApi, CATEGORY_OPTIONS } from "@/services/api";
import { useAuthStore } from "@/store/authStore";
import { CategoryBadge } from "@/components/ui/Alert";
import {
  Sparkles,
  Send,
  Square,
  BookOpen,
  ArrowUpRight,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";

const STARTER_PROMPTS = [
  "How should I structure my resume for software engineering internships?",
  "Which DSA topics are most important for on-campus coding interviews?",
  "How can I prepare for technical and HR placement rounds?",
];

const AskQueryPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [expandedCitationKey, setExpandedCitationKey] = useState(null);
  const [escalatingIdx, setEscalatingIdx] = useState(null);
  const [escalatedInfo, setEscalatedInfo] = useState({});
  const [selectedCategory, setSelectedCategory] = useState("");
  const abortRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleReset = () => {
    stopStreaming();
    setMessages([]);
    setEscalatedInfo({});
    setSelectedCategory("");
  };

  const sendQuestion = async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (question.length < 3 || isStreaming) return;

    const history = messages
      .filter((m) => m.content?.trim())
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg = { role: "user", content: question };
    const assistantPlaceholder = {
      role: "assistant",
      content: "",
      citedFAQs: [],
      contextStrength: null,
      suggestedCategory: "general",
      originalQuestion: question,
      isStreaming: true,
    };

    const nextMessages = [...messages, userMsg, assistantPlaceholder];
    const assistantIndex = nextMessages.length - 1;
    setMessages(nextMessages);
    setInput("");
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await queryApi.streamAsk(
        { question, history },
        {
          signal: controller.signal,
          onMetadata: (meta) => {
            setMessages((prev) =>
              prev.map((m, idx) =>
                idx === assistantIndex
                  ? {
                      ...m,
                      citedFAQs: meta.citedFAQs || [],
                      contextStrength: meta.contextStrength || null,
                      suggestedCategory: meta.suggestedCategory || "general",
                    }
                  : m,
              ),
            );
          },
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((m, idx) =>
                idx === assistantIndex ? { ...m, content: m.content + token } : m,
              ),
            );
          },
          onDone: (donePayload) => {
            setMessages((prev) =>
              prev.map((m, idx) =>
                idx === assistantIndex
                  ? {
                      ...m,
                      content: donePayload.aiAnswer || m.content,
                      citedFAQs: donePayload.citedFAQs || m.citedFAQs,
                      contextStrength: donePayload.contextStrength || m.contextStrength,
                      suggestedCategory: donePayload.suggestedCategory || m.suggestedCategory,
                      isStreaming: false,
                    }
                  : m,
              ),
            );
          },
          onError: (err) => {
            toast.error(err.message || "AI stream interrupted");
          },
        },
      );
    } catch (err) {
      if (err.name !== "AbortError") {
        // Fallback to non-streaming POST /queries/ask
        try {
          const fallback = await queryApi.ask(question, history);
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === assistantIndex
                ? {
                    ...m,
                    content:
                      fallback.aiAnswer ||
                      "No AI answer available. You can escalate this question to expert contributors below.",
                    citedFAQs: fallback.citedFAQs || [],
                    contextStrength: fallback.contextStrength || null,
                    suggestedCategory: fallback.suggestedCategory || "general",
                    isStreaming: false,
                  }
                : m,
            ),
          );
        } catch (fallbackErr) {
          toast.error(fallbackErr.response?.data?.message || err.message || "Failed to ask AI");
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === assistantIndex
                ? {
                    ...m,
                    content: "Unable to generate AI preview right now. You can still escalate this question to contributors.",
                    isStreaming: false,
                  }
                : m,
            ),
          );
        }
      }
    } finally {
      abortRef.current = null;
      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === assistantIndex ? { ...m, isStreaming: false } : m,
        ),
      );
      setIsStreaming(false);
    }
  };

  const handleEscalate = async (msg, idx) => {
    if (!isAuthenticated) {
      toast.error("Please sign in to escalate questions to contributors");
      navigate("/login");
      return;
    }
    if (user?.role === "admin") {
      toast.error("Administrators cannot submit queries");
      return;
    }

    const questionText = msg.originalQuestion || "";
    if (questionText.length < 10) {
      toast.error("Please ask a question with at least 10 characters to submit to contributors");
      return;
    }

    setEscalatingIdx(idx);
    try {
      const res = await queryApi.submit({
        question: questionText,
        force: true,
        ...(selectedCategory && { category: selectedCategory }),
        escalatedFromRag: true,
        ragContextSummary: (msg.content || "").slice(0, 500),
      });
      const created = res.data?.query;
      setEscalatedInfo((prev) => ({
        ...prev,
        [idx]: {
          id: created?._id,
          category: created?.category || msg.suggestedCategory,
          matchedCount: created?.matchedExperts?.length || 0,
        },
      }));
      toast.success("Escalated to the live contributor pool!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not escalate query");
    } finally {
      setEscalatingIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-teal-600" />
            Ask AI Assistant
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Multi-turn streaming answers grounded in verified FAQs, with one-click escalation to experts.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="btn-ghost border border-stone-200 text-xs self-start"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Conversation
          </button>
        )}
      </div>

      {/* Chat Transcript */}
      <div className="card min-h-[420px] flex flex-col justify-between gap-4">
        {messages.length === 0 ? (
          <div className="my-auto py-8 text-center space-y-6">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center mx-auto">
              <Sparkles className="w-7 h-7 text-teal-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Ask follow-up questions in real time
              </h2>
              <p className="text-sm text-stone-500 max-w-md mx-auto mt-1">
                I search our knowledge base, stream a cited answer, and let you escalate unanswered questions directly to domain experts.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  className="text-xs font-medium px-3.5 py-2 rounded-full bg-stone-50 hover:bg-teal-50 border border-stone-200 hover:border-teal-300 text-stone-700 hover:text-teal-700 transition-all"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5 max-h-[540px] overflow-y-auto pr-1 scrollbar-thin">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-stone-900 text-white"
                      : "bg-stone-50 border border-stone-200 text-stone-800 w-full"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-stone-200/70">
                      <span className="text-xs font-bold text-teal-700 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        CSFAQs RAG Assistant
                      </span>
                      {msg.contextStrength && (
                        <span
                          className={`badge ${
                            msg.contextStrength.confidence === "high"
                              ? "badge-green"
                              : msg.contextStrength.confidence === "medium"
                                ? "badge-yellow"
                                : "badge-red"
                          }`}
                        >
                          {msg.contextStrength.confidence === "none"
                            ? "No Direct FAQ Match"
                            : `${msg.contextStrength.confidence} confidence`}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="whitespace-pre-line">
                    {msg.content || (msg.isStreaming ? "Searching knowledge base..." : "")}
                    {msg.isStreaming && (
                      <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-teal-600 animate-pulse" />
                    )}
                  </p>

                  {/* Citations */}
                  {msg.role === "assistant" && msg.citedFAQs?.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-stone-200/70 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        Cited FAQ Sources ({msg.citedFAQs.length})
                      </p>
                      <div className="grid gap-2">
                        {msg.citedFAQs.map((cite, cIdx) => {
                          const key = `${idx}-${cIdx}`;
                          const open = expandedCitationKey === key;
                          return (
                            <div
                              key={key}
                              className="rounded-xl bg-white border border-stone-200 p-2.5 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedCitationKey(open ? null : key)}
                                className="w-full flex items-center justify-between gap-2 text-left"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-teal-700">[{cite.ref}]</span>
                                  <span className="font-semibold text-stone-800">{cite.title}</span>
                                  <CategoryBadge category={cite.category} />
                                  <span className="badge badge-slate">{cite.matchType}</span>
                                </div>
                                {open ? (
                                  <ChevronUp className="w-4 h-4 text-stone-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                                )}
                              </button>
                              {open && cite.excerpt && (
                                <p className="mt-2 pt-2 border-t border-stone-100 text-stone-600">
                                  {cite.excerpt}...
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Escalation Action */}
                  {msg.role === "assistant" && !msg.isStreaming && user?.role !== "admin" && (
                    <div className="mt-4 pt-3 border-t border-stone-200/70">
                      {escalatedInfo[idx] ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Escalated in category "{escalatedInfo[idx].category}" (
                            {escalatedInfo[idx].matchedCount} expert
                            {escalatedInfo[idx].matchedCount === 1 ? "" : "s"} notified)
                          </span>
                          <Link to="/dashboard" className="font-bold underline">
                            View in Dashboard
                          </Link>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs text-stone-600">
                            {msg.contextStrength?.needsEscalation ? (
                              <>
                                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                                <span>Limited FAQ context — escalate to community experts?</span>
                              </>
                            ) : (
                              <span>Need deeper advice beyond the FAQs?</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={selectedCategory || msg.suggestedCategory || "general"}
                              onChange={(e) => setSelectedCategory(e.target.value)}
                              className="input-field py-1.5 px-2.5 text-xs w-auto"
                              aria-label="Category override"
                            >
                              {CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={escalatingIdx === idx}
                              onClick={() => handleEscalate(msg, idx)}
                              className="btn-primary py-1.5 px-3 text-xs"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              {escalatingIdx === idx
                                ? "Escalating..."
                                : "Escalate to Contributors"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="pt-3 border-t border-stone-200 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              messages.length === 0
                ? "Ask anything about internships, placements, resumes, or DSA..."
                : "Ask a follow-up question..."
            }
            className="input-field flex-1"
            disabled={isStreaming}
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="btn-danger justify-center shrink-0"
            >
              <Square className="w-4 h-4" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={input.trim().length < 3}
              className="btn-primary justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask AI
            </button>
          )}
        </form>
      </div>
    </div>
  );
};

export default AskQueryPage;
