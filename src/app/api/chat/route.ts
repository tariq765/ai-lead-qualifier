import { NextRequest, NextResponse } from "next/server";
import { NICHES, type NicheId } from "@/lib/niches";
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

function extractFallbackFields(text: string, current: LeadState): LeadState {
  const next = { ...current };
  const emailMatch = text.match(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/);
  if (emailMatch) next.email = emailMatch[0];

  const phoneMatch = text.match(/(?:\+?\d[\d\s\-()]{7,16}\d)/);
  if (phoneMatch && !/[$£€]/.test(text)) {
    next.whatsapp = phoneMatch[0].trim();
  }

  const budgetMatch = text.match(
    /([$£€]\s?[\d,]+(?:\.\d+)?[kKmM]?|\d+[\d,]*(?:\.\d+)?\s?(?:dollars?|usd|aed|dirhams?|gbp|pounds?|euros?|pkr|sar|riyals?|lakh|crore|k))/i
  );
  if (budgetMatch) {
    next.budget = budgetMatch[0].trim();
  } else if (
    next.name &&
    next.need &&
    !next.budget &&
    /^\d[\d,]{1,10}(?:\.\d+)?$/.test(text.trim())
  ) {
    next.budget = `$${text.trim()}`;
  }

  if (/\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s?(?:am|pm))\b/i.test(text)) {
    next.preferredTime = text.trim().slice(0, 60);
  }

  if (!next.name) {
    const nameMatch = text.match(/(?:i am|i'm|my name is|this is|name is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
    if (nameMatch) {
      next.name = nameMatch[1].trim();
    } else if (
      text.trim().split(/\s+/).length <= 3 &&
      !emailMatch &&
      !budgetMatch &&
      !phoneMatch &&
      !looksLikeGreetingOrQuestion(text)
    ) {
      next.name = text.trim();
    }
  }

  if (
    !next.need &&
    text.trim().length > 8 &&
    !emailMatch &&
    !phoneMatch &&
    !looksLikeGreetingOrQuestion(text) &&
    text.trim() !== next.name
  ) {
    next.need = text.trim().slice(0, 70);
  }

  const filled = [next.name, next.email, next.whatsapp, next.need, next.budget, next.preferredTime].filter(Boolean).length;
  if (next.preferredTime && (next.email || next.whatsapp)) {
    next.status = "Booked";
    next.score = "Hot";
  } else if (filled >= 2) {
    next.status = "Qualified";
    next.score = next.budget ? "Hot" : "Warm";
  }
  return next;
}

function buildFallbackReply(lead: LeadState, lastUserMsg: string, businessName: string): string {
  const low = lastUserMsg.toLowerCase();
  const isGreeting = looksLikeGreetingOrQuestion(lastUserMsg) && !lastUserMsg.includes("?");

  if (!lead.name) {
    if (lead.need) {
      return `Got it! We'd love to help you with "${lead.need}" at ${businessName}. Before we go further, may I know your name?`;
    }
    if (isGreeting) {
      return `Hello! Welcome to ${businessName}. I'm your 24/7 AI Receptionist — may I have your name first so I can assist you?`;
    }
    return `Thanks for reaching out to ${businessName}! I'd be happy to help with that. First, what is your name?`;
  }

  if (!lead.need) {
    return `Nice to meet you, ${lead.name}! What are you looking for today (for example: buying a property, booking a consultation, or pricing)?`;
  }
  if (!lead.budget) {
    return `Sounds great, ${lead.name}! To share the best options for "${lead.need}", what approximate budget do you have in mind?`;
  }
  if (!lead.email) {
    return `Perfect, ${lead.name} (${lead.budget} noted). What's your email address so we can send you the details?`;
  }
  if (!lead.whatsapp) {
    return `Thanks! Could you also share your WhatsApp number (with country code) so our team can message you directly?`;
  }
  if (!lead.preferredTime) {
    return `Awesome! Last step — what day and time works best for a quick call or visit?`;
  }
  if (low.includes("thank")) {
    return `You're most welcome, ${lead.name}! Our team will reach out to you on WhatsApp (${lead.whatsapp}) before ${lead.preferredTime}.`;
  }
  return `All set, ${lead.name}! Your booking for "${lead.need}" is confirmed for ${lead.preferredTime}. We've saved your email (${lead.email}) and WhatsApp (${lead.whatsapp}) in our Owner CRM.`;
}

async function persistIfMeaningful(sessionId: string, nicheId: NicheId, lead: LeadState) {
  if (!lead.name && !lead.email && !lead.whatsapp && !lead.need) return "none";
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
    const nicheId = (body.niche as NicheId) || "real_estate";
    const niche = NICHES[nicheId] || NICHES.real_estate;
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
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      const updatedLead = extractFallbackFields(lastUserMsg, currentLead);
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

Current collected lead info: ${JSON.stringify(currentLead)}
Conversation so far:
${messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n")}

Respond ONLY with valid JSON (no markdown fences) in this exact shape:
{
  "reply": "Short, friendly 1-3 sentence response asking for the next missing field or confirming the booking.",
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

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        }),
      }
    );

    if (!geminiRes.ok) {
      const updatedLead = extractFallbackFields(lastUserMsg, currentLead);
      const storage = await persistIfMeaningful(sessionId, nicheId, updatedLead);
      return NextResponse.json({
        reply: buildFallbackReply(updatedLead, lastUserMsg, niche.businessName),
        leadState: updatedLead,
        mode: "demo-fallback",
        storage,
      });
    }

    const data = await geminiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(rawText);
    const updatedLead: LeadState = parsed.leadState || currentLead;
    const storage = await persistIfMeaningful(sessionId, nicheId, updatedLead);

    return NextResponse.json({
      reply: parsed.reply || buildFallbackReply(updatedLead, lastUserMsg, niche.businessName),
      leadState: updatedLead,
      mode: "gemini-live",
      storage,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process chat right now." },
      { status: 500 }
    );
  }
}
