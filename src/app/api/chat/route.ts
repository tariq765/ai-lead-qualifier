import { NextRequest, NextResponse } from "next/server";
import { NICHES, type NicheId } from "@/lib/niches";
import { upsertLead } from "@/lib/db";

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

function extractFallbackFields(text: string, current: LeadState): LeadState {
  const next = { ...current };
  const emailMatch = text.match(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/);
  if (emailMatch) next.email = emailMatch[0];

  const phoneMatch = text.match(/(?:\+?\d[\d\s\-()]{7,16}\d)/);
  if (phoneMatch && !/[$£€]/.test(text)) {
    next.whatsapp = phoneMatch[0].trim();
  }

  const budgetMatch = text.match(/([$£€]\s?[\d,]+(?:\.\d+)?[kKmM]?|\d+[\d,]*\s?(?:usd|aed|gbp|k))/i);
  if (budgetMatch) next.budget = budgetMatch[0].trim();

  if (/\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s?(?:am|pm))\b/i.test(text)) {
    next.preferredTime = text.trim().slice(0, 60);
  }

  if (!next.name) {
    const nameMatch = text.match(/(?:i am|i'm|my name is|this is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
    if (nameMatch) {
      next.name = nameMatch[1].trim();
    } else if (text.trim().split(/\s+/).length <= 3 && !emailMatch && !budgetMatch && !phoneMatch) {
      next.name = text.trim();
    }
  }

  if (!next.need && text.trim().length > 8 && !emailMatch && !phoneMatch && text.trim() !== next.name) {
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

function buildFallbackReply(lead: LeadState, businessName: string): string {
  if (!lead.name) {
    return `Thanks for reaching out to ${businessName}! May I have your full name so I can personalize your request?`;
  }
  if (!lead.need) {
    return `Nice to meet you, ${lead.name}! What specific service or property are you looking for today?`;
  }
  if (!lead.budget) {
    return `Got it — "${lead.need}". What approximate budget range do you have in mind?`;
  }
  if (!lead.email) {
    return `Perfect, ${lead.name}. What's the best email address to send your details to?`;
  }
  if (!lead.whatsapp) {
    return `Thanks! Could you also share your WhatsApp number (with country code) so our team can reach you quickly?`;
  }
  if (!lead.preferredTime) {
    return `Great! Lastly, what day and time works best for a quick consultation or viewing?`;
  }
  return `All set, ${lead.name}! Your appointment for "${lead.need}" is booked for ${lead.preferredTime}. We've saved your email (${lead.email}) & WhatsApp (${lead.whatsapp}) in our Owner CRM.`;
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
        reply: buildFallbackReply(updatedLead, niche.businessName),
        leadState: updatedLead,
        mode: "demo",
        storage,
      });
    }

    const prompt = `${niche.systemContext}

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
        reply: buildFallbackReply(updatedLead, niche.businessName),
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
      reply: parsed.reply || buildFallbackReply(updatedLead, niche.businessName),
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
