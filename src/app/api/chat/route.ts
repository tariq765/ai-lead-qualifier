import { NextRequest, NextResponse } from "next/server";
import { isValidNiche, NICHES, type NicheId } from "@/lib/niches";
import { getBusinessInfo, upsertLead } from "@/lib/db";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface LeadState {
  name: string;
  email: string;
  whatsapp: string;
  need: string;
  budget: string;
  preferredTime: string;
  score: "Hot" | "Warm" | "New";
  status: "Booked" | "Qualified" | "In Chat";
}

const GEMINI_MODELS = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
];

const NON_NAME_WORDS = new Set([
  "hi", "hello", "hey", "salam", "assalamualaikum", "aoa", "hola",
  "yes", "no", "ok", "okay", "sure", "thanks", "thank", "please",
  "price", "cost", "info", "details", "help", "booking", "book",
]);

function looksLikeGreetingOrQuestion(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  if (!clean || text.includes("?")) return true;
  const words = clean.split(/\s+/);
  return words.every((w) => NON_NAME_WORDS.has(w));
}

function extractFieldsFromText(text: string, current: LeadState): Partial<LeadState> {
  const extracted: Partial<LeadState> = {};
  const trimmed = text.trim();
  if (!trimmed) return extracted;

  const emailMatch = trimmed.match(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/);
  if (emailMatch) extracted.email = emailMatch[0];

  const phoneMatch = trimmed.match(/(?:\+?\d[\d\s\-()]{7,16}\d)/);
  if (phoneMatch && !/[$£€]/.test(trimmed)) {
    extracted.whatsapp = phoneMatch[0].trim();
  }

  const budgetMatch = trimmed.match(
    /([$£€]\s?[\d,]+(?:\.\d+)?[kKmM]?|\d+[\d,]*(?:\.\d+)?\s?(?:dollars?|usd|aed|dirhams?|gbp|pounds?|euros?|pkr|sar|riyals?|lakh|crore|k)\b)/i
  );
  if (budgetMatch) {
    extracted.budget = budgetMatch[0].trim();
  } else if (
    current.need &&
    !current.budget &&
    /^\d[\d,]{1,10}(?:\.\d+)?$/.test(trimmed)
  ) {
    extracted.budget = `$${trimmed}`;
  }

  if (
    /\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/i.test(
      trimmed
    )
  ) {
    extracted.preferredTime = trimmed.slice(0, 60);
  }

  const nameMatch = trimmed.match(
    /(?:my name is|i am|i'm|this is|call me|name is)\s+([A-Za-z][a-zA-Z'-]+(?:\s+[A-Za-z][a-zA-Z'-]+)?)/i
  );
  if (nameMatch) {
    const candidate = nameMatch[1].trim();
    if (!NON_NAME_WORDS.has(candidate.toLowerCase())) {
      extracted.name = candidate;
    }
  } else if (
    !current.name &&
    trimmed.split(/\s+/).length <= 3 &&
    !emailMatch &&
    !budgetMatch &&
    !phoneMatch &&
    !extracted.preferredTime &&
    !looksLikeGreetingOrQuestion(trimmed)
  ) {
    extracted.name = trimmed;
  }

  // Only treat text as `need` if it is not purely a greeting, name intro, email, phone, budget, or time
  const withoutIntro = trimmed
    .replace(/^(?:hi|hello|hey|salam)[,!.\s]*/i, "")
    .replace(/(?:my name is|i am|i'm|this is|call me|name is)\s+[A-Za-z][a-zA-Z'-]+(?:\s+[A-Za-z][a-zA-Z'-]+)?[,!.\s]*/i, "")
    .trim();

  if (
    !current.need &&
    withoutIntro.length > 8 &&
    !emailMatch &&
    !phoneMatch &&
    !budgetMatch &&
    !extracted.preferredTime &&
    !looksLikeGreetingOrQuestion(withoutIntro) &&
    withoutIntro !== (extracted.name || current.name)
  ) {
    extracted.need = withoutIntro.slice(0, 80);
  }

  return extracted;
}

function mergeAndNormalizeLead(
  current: LeadState,
  incoming: Partial<LeadState>,
  lastUserMsg: string
): LeadState {
  const fallbackExtracted = extractFieldsFromText(lastUserMsg, current);

  const merged: LeadState = {
    name: (incoming.name ?? "").trim() || fallbackExtracted.name || current.name || "",
    email: (incoming.email ?? "").trim() || fallbackExtracted.email || current.email || "",
    whatsapp: (incoming.whatsapp ?? "").trim() || fallbackExtracted.whatsapp || current.whatsapp || "",
    need: (incoming.need ?? "").trim() || fallbackExtracted.need || current.need || "",
    budget: (incoming.budget ?? "").trim() || fallbackExtracted.budget || current.budget || "",
    preferredTime:
      (incoming.preferredTime ?? "").trim() ||
      fallbackExtracted.preferredTime ||
      current.preferredTime ||
      "",
    score: "New",
    status: "In Chat",
  };

  const hasContact = Boolean(merged.email || merged.whatsapp);
  const filledCount = [
    merged.name,
    merged.need,
    merged.budget,
    merged.email,
    merged.whatsapp,
    merged.preferredTime,
  ].filter(Boolean).length;

  if (merged.preferredTime && hasContact) {
    merged.status = "Booked";
  } else if (incoming.status === "Booked" && merged.preferredTime) {
    merged.status = "Booked";
  } else if (filledCount >= 2) {
    merged.status = "Qualified";
  } else {
    merged.status = "In Chat";
  }

  if (merged.status === "Booked" || Boolean(merged.budget) || (Boolean(merged.preferredTime) && Boolean(merged.need))) {
    merged.score = "Hot";
  } else if (merged.status === "Qualified" || filledCount >= 1) {
    merged.score = "Warm";
  } else {
    merged.score = "New";
  }

  return merged;
}

function buildFallbackReply(lead: LeadState, lastUserMsg: string, businessName: string): string {
  const low = lastUserMsg.toLowerCase();
  const isGreeting = looksLikeGreetingOrQuestion(lastUserMsg) && !lastUserMsg.includes("?");

  if (!lead.need && !lead.name) {
    if (isGreeting) {
      return `Hello! Welcome to ${businessName}. I'm your 24/7 AI Receptionist — may I have your name and what you're looking for today?`;
    }
    return `Thanks for reaching out to ${businessName}! Could you share your name and how we can help you today?`;
  }

  if (!lead.name) {
    if (lead.budget && lead.need) {
      return `Great, ${lead.budget} noted for "${lead.need}"! May I have your name so I can prepare the best options for you?`;
    }
    if (lead.budget) {
      return `Got it, ${lead.budget} budget noted! What's your name, and what specific service or option are you interested in?`;
    }
    return `Got it! We'd love to help you with "${lead.need}" at ${businessName}. May I have your name and approximate budget?`;
  }

  if (!lead.need) {
    return `Nice to meet you, ${lead.name}! What are you looking for today so I can share the best options?`;
  }
  if (!lead.budget) {
    return `Sounds great, ${lead.name}! To tailor options for "${lead.need}", what approximate budget do you have in mind?`;
  }
  if (!lead.email) {
    return `Perfect, ${lead.name} (${lead.budget} noted). What's your email address so we can send you the details?`;
  }
  if (!lead.whatsapp) {
    return `Thanks, ${lead.name}! Could you share your WhatsApp number (with country code) so our team can reach you directly?`;
  }
  if (!lead.preferredTime) {
    return `Awesome! Last step — what day and time works best for your appointment or call?`;
  }
  if (low.includes("thank")) {
    return `You're most welcome, ${lead.name}! Our team will message you on WhatsApp (${lead.whatsapp}) before ${lead.preferredTime}.`;
  }
  return `All set, ${lead.name}! Your appointment for "${lead.need}" is confirmed for ${lead.preferredTime}. We've saved your email (${lead.email}) and WhatsApp (${lead.whatsapp}) in our Owner CRM.`;
}

function parseGeminiJson(rawText: string): { reply?: string; leadState?: Partial<LeadState> } | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

async function persistIfMeaningful(sessionId: string, nicheId: NicheId, lead: LeadState) {
  if (!lead.name && !lead.email && !lead.whatsapp && !lead.need && !lead.budget && !lead.preferredTime) {
    return "none";
  }
  return upsertLead({
    id: sessionId,
    name: lead.name,
    email: lead.email,
    whatsapp: lead.whatsapp,
    need: lead.need,
    budget: lead.budget,
    preferredTime: lead.preferredTime,
    score: lead.score,
    status: lead.status,
    niche: nicheId,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const nicheId: NicheId = isValidNiche(body.niche) ? body.niche : "real_estate";
    const niche = NICHES[nicheId];
    const sessionId = String(body.sessionId || `session-${nicheId}`);
    const messages = (body.messages as ChatMessage[]) || [];
    const currentLead: LeadState = body.leadState || {
      name: "",
      email: "",
      whatsapp: "",
      need: "",
      budget: "",
      preferredTime: "",
      score: "New",
      status: "In Chat",
    };

    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      const updatedLead = mergeAndNormalizeLead(currentLead, {}, lastUserMsg);
      const storage = await persistIfMeaningful(sessionId, nicheId, updatedLead);
      return NextResponse.json({
        reply: buildFallbackReply(updatedLead, lastUserMsg, niche.businessName),
        leadState: updatedLead,
        mode: "demo",
        storage,
      });
    }

    const { info: ownerInfo } = await getBusinessInfo(nicheId);

    const prompt = `${niche.systemContext}

Owner Business Info, Pricing & Timings (use this to answer customer questions accurately):
${ownerInfo}

Current collected lead info (NEVER erase existing non-empty values unless the user explicitly corrects them):
${JSON.stringify(currentLead)}

Conversation so far:
${messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n")}

Instructions:
1. Extract any newly mentioned fields (name, email, whatsapp, need, budget, preferredTime) from the conversation and keep all previously collected fields intact.
2. Do NOT put greetings or "my name is ..." into "need". "need" should be a short summary of the service/property/treatment/project they want.
3. Acknowledge what the user just shared (e.g. if they gave budget or interest before their name, acknowledge it naturally and ask for the next missing detail). Never repeat a question you already asked or ask for something already collected.
4. Guide the conversation naturally: name -> need -> budget -> email & WhatsApp -> preferredTime -> confirm booking.
5. Keep "reply" concise (1-3 warm, natural sentences).

Respond ONLY with valid JSON (no markdown fences) in this exact shape:
{
  "reply": "string",
  "leadState": {
    "name": "string or empty",
    "email": "string or empty",
    "whatsapp": "phone/WhatsApp number with country code or empty",
    "need": "short summary of what they want, or empty",
    "budget": "string or empty",
    "preferredTime": "string or empty",
    "score": "Hot | Warm | New",
    "status": "Booked | Qualified | In Chat"
  }
}`;

    let parsed: { reply?: string; leadState?: Partial<LeadState> } | null = null;
    let lastErrorReason = "unknown";

    for (const model of GEMINI_MODELS) {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text().catch(() => "");
        lastErrorReason = `${model}:${geminiRes.status}`;
        console.error(`Gemini API error (${lastErrorReason}):`, errText.slice(0, 300));
        continue;
      }

      const data = await geminiRes.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      parsed = parseGeminiJson(rawText);
      if (parsed) {
        break;
      }
      lastErrorReason = `${model}:invalid-json`;
    }

    if (!parsed) {
      const updatedLead = mergeAndNormalizeLead(currentLead, {}, lastUserMsg);
      const storage = await persistIfMeaningful(sessionId, nicheId, updatedLead);
      return NextResponse.json({
        reply: buildFallbackReply(updatedLead, lastUserMsg, niche.businessName),
        leadState: updatedLead,
        mode: "demo-fallback",
        fallbackReason: lastErrorReason,
        storage,
      });
    }

    const updatedLead = mergeAndNormalizeLead(currentLead, parsed.leadState || {}, lastUserMsg);
    const storage = await persistIfMeaningful(sessionId, nicheId, updatedLead);

    return NextResponse.json({
      reply: parsed.reply || buildFallbackReply(updatedLead, lastUserMsg, niche.businessName),
      leadState: updatedLead,
      mode: "gemini-live",
      storage,
    });
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json(
      { error: "Unable to process chat right now." },
      { status: 500 }
    );
  }
}
