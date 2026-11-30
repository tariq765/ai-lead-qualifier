"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Database,
  Flame,
  Send,
  Sparkles,
  Stethoscope,
  Briefcase,
  UserCheck,
  Clock,
  RotateCcw,
  MessageCircle,
} from "lucide-react";
import {
  DEFAULT_BUSINESS_INFO,
  INITIAL_LEADS,
  NICHES,
  type LeadRecord,
  type NicheId,
} from "@/lib/niches";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ActiveLeadState {
  name: string;
  email: string;
  whatsapp: string;
  need: string;
  budget: string;
  preferredTime: string;
  score: "Hot" | "Warm" | "New";
  status: "Booked" | "Qualified" | "In Chat";
}

const EMPTY_LEAD: ActiveLeadState = {
  name: "",
  email: "",
  whatsapp: "",
  need: "",
  budget: "",
  preferredTime: "",
  score: "New",
  status: "In Chat",
};

const NICHE_ICONS: Record<NicheId, React.ReactNode> = {
  real_estate: <Building2 className="h-4 w-4" />,
  clinic: <Stethoscope className="h-4 w-4" />,
  agency: <Briefcase className="h-4 w-4" />,
};

interface NicheSession {
  sessionId: string;
  messages: ChatMessage[];
  activeLead: ActiveLeadState;
}

function createSessionId(niche: NicheId): string {
  return `lead-${niche}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialSessions(): Record<NicheId, NicheSession> {
  return {
    real_estate: {
      sessionId: createSessionId("real_estate"),
      messages: [{ role: "assistant", content: NICHES.real_estate.greeting }],
      activeLead: { ...EMPTY_LEAD },
    },
    clinic: {
      sessionId: createSessionId("clinic"),
      messages: [{ role: "assistant", content: NICHES.clinic.greeting }],
      activeLead: { ...EMPTY_LEAD },
    },
    agency: {
      sessionId: createSessionId("agency"),
      messages: [{ role: "assistant", content: NICHES.agency.greeting }],
      activeLead: { ...EMPTY_LEAD },
    },
  };
}

function createInitialLeadsByNiche(): Record<NicheId, LeadRecord[]> {
  return {
    real_estate: INITIAL_LEADS.filter((l) => l.niche === "real_estate"),
    clinic: INITIAL_LEADS.filter((l) => l.niche === "clinic"),
    agency: INITIAL_LEADS.filter((l) => l.niche === "agency"),
  };
}

export default function HomePage() {
  const [nicheId, setNicheId] = useState<NicheId>("real_estate");
  const [sessionsByNiche, setSessionsByNiche] = useState<Record<NicheId, NicheSession>>(
    () => createInitialSessions()
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [leadsByNiche, setLeadsByNiche] = useState<Record<NicheId, LeadRecord[]>>(
    () => createInitialLeadsByNiche()
  );
  const [aiMode, setAiMode] = useState<string>("ready");
  const [storageMode, setStorageMode] = useState<string>("loading");
  const [businessInfoByNiche, setBusinessInfoByNiche] = useState<Record<NicheId, string>>({
    ...DEFAULT_BUSINESS_INFO,
  });
  const [savingInfo, setSavingInfo] = useState<boolean>(false);
  const [infoSaved, setInfoSaved] = useState<boolean>(false);

  const niche = NICHES[nicheId];
  const currentSession = sessionsByNiche[nicheId];
  const messages = currentSession.messages;
  const activeLead = currentSession.activeLead;
  const leads = leadsByNiche[nicheId];
  const businessInfo = businessInfoByNiche[nicheId];

  const fetchLeads = useCallback(async (targetNiche: NicheId, signal?: AbortSignal) => {
    try {
      const res = await fetch(`/api/leads?niche=${targetNiche}`, {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.leads)) {
        setLeadsByNiche((prev) => ({
          ...prev,
          [targetNiche]: data.leads,
        }));
      }
      if (data.storage) {
        setStorageMode(data.storage);
      }
    } catch {
      // Keep existing state on network error or abort
    }
  }, []);

  const fetchBusinessInfo = useCallback(async (targetNiche: NicheId, signal?: AbortSignal) => {
    try {
      const res = await fetch(`/api/business-info?niche=${targetNiche}`, {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.info === "string") {
        setBusinessInfoByNiche((prev) => ({
          ...prev,
          [targetNiche]: data.info,
        }));
      }
    } catch {
      // Keep existing state on network error or abort
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchLeads(nicheId, controller.signal);
    fetchBusinessInfo(nicheId, controller.signal);
    return () => controller.abort();
  }, [fetchLeads, fetchBusinessInfo, nicheId]);

  const saveOwnerInfo = async () => {
    if (savingInfo) return;
    const targetNiche = nicheId;
    setSavingInfo(true);
    setInfoSaved(false);
    try {
      const res = await fetch("/api/business-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ niche: targetNiche, info: businessInfoByNiche[targetNiche] }),
      });
      if (res.ok) {
        setInfoSaved(true);
        setTimeout(() => setInfoSaved(false), 3000);
      }
    } finally {
      setSavingInfo(false);
    }
  };

  const switchNiche = (nextNiche: NicheId) => {
    setNicheId(nextNiche);
    setInput("");
    setInfoSaved(false);
  };

  const resetChat = () => {
    setSessionsByNiche((prev) => ({
      ...prev,
      [nicheId]: {
        sessionId: createSessionId(nicheId),
        messages: [{ role: "assistant", content: niche.greeting }],
        activeLead: { ...EMPTY_LEAD },
      },
    }));
    setInput("");
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const targetNiche = nicheId;
    const targetSession = sessionsByNiche[targetNiche];
    const nextMessages: ChatMessage[] = [...targetSession.messages, { role: "user", content: text }];

    setSessionsByNiche((prev) => ({
      ...prev,
      [targetNiche]: {
        ...prev[targetNiche],
        messages: nextMessages,
      },
    }));
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche: targetNiche,
          sessionId: targetSession.sessionId,
          messages: nextMessages,
          leadState: targetSession.activeLead,
        }),
      });
      const data = await res.json();

      if (data.reply) {
        setSessionsByNiche((prev) => ({
          ...prev,
          [targetNiche]: {
            ...prev[targetNiche],
            messages: [...nextMessages, { role: "assistant", content: data.reply }],
            activeLead: data.leadState || prev[targetNiche].activeLead,
          },
        }));
      } else if (data.leadState) {
        setSessionsByNiche((prev) => ({
          ...prev,
          [targetNiche]: {
            ...prev[targetNiche],
            activeLead: data.leadState,
          },
        }));
      }
      if (data.mode) {
        setAiMode(data.mode);
      }
      if (data.storage && data.storage !== "none") {
        setStorageMode(data.storage);
      }
      if (data.leadState) {
        await fetchLeads(targetNiche);
      }
    } catch {
      setSessionsByNiche((prev) => ({
        ...prev,
        [targetNiche]: {
          ...prev[targetNiche],
          messages: [
            ...nextMessages,
            { role: "assistant", content: "Sorry, something went wrong. Please try again." },
          ],
        },
      }));
    } finally {
      setLoading(false);
    }
  };

  const bookedCount = leads.filter((l) => l.status === "Booked").length;
  const hotCount = leads.filter((l) => l.score === "Hot").length;

  return (
    <main className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white">
                AI Receptionist &amp; Lead Qualifier
              </h1>
              <p className="text-xs text-slate-400">
                24/7 Automated Customer Chat + Instant Appointment Booking + Owner CRM
              </p>
            </div>
          </div>

          {/* Niche Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(NICHES) as NicheId[]).map((id) => {
              const active = id === nicheId;
              return (
                <button
                  key={id}
                  onClick={() => switchNiche(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-500/30"
                      : "bg-slate-900 text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800"
                  }`}
                >
                  {NICHE_ICONS[id]}
                  {NICHES[id].label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Split View */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left: Customer AI Chat */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <h2 className="text-sm font-semibold text-white">{niche.businessName}</h2>
              </div>
              <p className="text-xs text-slate-400">
                {niche.city} · {niche.tagline}
              </p>
            </div>
            <button
              onClick={resetChat}
              title="Start New Customer Chat"
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Chat
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ minHeight: 360, maxHeight: 440 }}>
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-800/90 text-slate-100 ring-1 ring-slate-700/70"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-slate-800 px-3.5 py-2 text-xs text-slate-400">
                  AI Receptionist is typing...
                </div>
              </div>
            )}
          </div>

          {/* Quick Demo Prompts */}
          <div className="border-t border-slate-800/80 bg-slate-950/40 px-4 py-2.5">
            <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Sparkles className="h-3 w-3 text-indigo-400" />
              1-Click Test Prompts:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {niche.quickPrompts.map((q) => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  className="rounded-md bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-800 bg-slate-900 p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type as a customer (name, budget, time)..."
              className="flex-1 rounded-xl bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 ring-1 ring-slate-800 focus:ring-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Right: Owner CRM & Live Extraction */}
        <section className="flex flex-col gap-5 lg:col-span-7">
          {/* Stats */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Qualified Leads</span>
                <UserCheck className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{leads.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Hot Leads Ready</span>
                <Flame className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{hotCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Appointments Booked</span>
                <CalendarCheck className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{bookedCount}</p>
            </div>
          </div>

          {/* Live Extracted Card */}
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Live AI Lead Extraction (Current Chat)
              </h3>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] text-slate-300 ring-1 ring-slate-700">
                Engine: {aiMode}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-6">
              <div>
                <p className="text-slate-400">Name</p>
                <p className="mt-0.5 font-medium text-white">{activeLead.name || "—"}</p>
              </div>
              <div>
                <p className="text-slate-400">Budget</p>
                <p className="mt-0.5 font-medium text-emerald-300">{activeLead.budget || "—"}</p>
              </div>
              <div>
                <p className="text-slate-400">Email</p>
                <p className="mt-0.5 truncate font-medium text-white">{activeLead.email || "—"}</p>
              </div>
              <div>
                <p className="text-slate-400">WhatsApp</p>
                <p className="mt-0.5 truncate font-medium text-emerald-300">{activeLead.whatsapp || "—"}</p>
              </div>
              <div>
                <p className="text-slate-400">Appointment</p>
                <p className="mt-0.5 font-medium text-white">{activeLead.preferredTime || "—"}</p>
              </div>
              <div>
                <p className="text-slate-400">Status</p>
                <p className="mt-0.5 font-semibold text-indigo-300">{activeLead.status}</p>
              </div>
            </div>
          </div>

          {/* Owner Business Info / FAQ (AI Knowledge Base) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Owner Business Info &amp; Pricing (AI Knowledge Base)
                </h3>
                <p className="text-[11px] text-slate-400">
                  AI uses these exact prices, timings &amp; details for {niche.label}
                </p>
              </div>
              <button
                onClick={saveOwnerInfo}
                disabled={savingInfo}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {savingInfo ? "Saving..." : infoSaved ? "Saved!" : "Save Info"}
              </button>
            </div>
            <textarea
              rows={2}
              value={businessInfo}
              onChange={(e) => {
                const value = e.target.value;
                setBusinessInfoByNiche((prev) => ({
                  ...prev,
                  [nicheId]: value,
                }));
              }}
              placeholder="Enter office timings, prices, locations, and FAQs..."
              className="mt-2.5 w-full rounded-xl bg-slate-950 p-2.5 text-xs text-slate-200 placeholder-slate-500 ring-1 ring-slate-800 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          {/* Owner CRM Table */}
          <div className="flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h3 className="text-sm font-semibold text-white">
                Owner CRM &amp; Booked Appointments
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
                <Database className="h-3 w-3 text-emerald-400" />
                {storageMode === "postgres" ? "PostgreSQL Connected" : "Demo Storage"}
              </span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {leads.map((lead) => (
                <div
                  key={lead.id}
                  className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{lead.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          lead.score === "Hot"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-sky-500/20 text-sky-300"
                        }`}
                      >
                        {lead.score}
                      </span>
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        {NICHES[lead.niche]?.label || lead.niche}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {lead.need} · <span className="text-emerald-400">{lead.budget}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {lead.preferredTime} · {lead.email}
                      {lead.whatsapp ? ` · ${lead.whatsapp}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    {lead.whatsapp && (
                      <a
                        href={`https://wa.me/${lead.whatsapp.replace(/[^\d]/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-600/20 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-600/30"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        lead.status === "Booked"
                          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                          : "bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {lead.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
