export type NicheId = "real_estate" | "clinic" | "agency";

export function isValidNiche(value: unknown): value is NicheId {
  return value === "real_estate" || value === "clinic" || value === "agency";
}

export const DEFAULT_BUSINESS_INFO: Record<NicheId, string> = {
  real_estate:
    "Office: Business Bay, Dubai. Timings: Mon-Sat 9 AM - 8 PM GST. 2BR Apartments in Dubai Marina start at $420,000. Off-plan payment plans: 60/40. Private viewings available daily.",
  clinic:
    "Clinic: Mayfair, London. Timings: Mon-Fri 9 AM - 6 PM, Sat 10 AM - 3 PM GMT. Invisalign starts at £2,800 (0% finance available). Dental implants from £2,200. Free 15-min initial assessment.",
  agency:
    "Studio: New York & Remote. Timings: Mon-Fri 9 AM - 6 PM EST. Custom Next.js + AI Automation packages start at $2,500. Delivery time: 2-4 weeks. Free 15-min discovery call.",
};

export interface LeadRecord {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  need: string;
  budget: string;
  preferredTime: string;
  score: "Hot" | "Warm" | "New";
  status: "Booked" | "Qualified" | "In Chat";
  niche: NicheId;
  createdAt: string;
}

export interface NicheConfig {
  id: NicheId;
  label: string;
  businessName: string;
  city: string;
  tagline: string;
  greeting: string;
  quickPrompts: string[];
  systemContext: string;
}

export const NICHES: Record<NicheId, NicheConfig> = {
  real_estate: {
    id: "real_estate",
    label: "Real Estate (Dubai)",
    businessName: "Skyline Properties Dubai",
    city: "Dubai, UAE",
    tagline: "Luxury Apartments & Off-Plan Investment",
    greeting:
      "Hi! Welcome to Skyline Properties Dubai. Are you looking to buy, invest, or book a private property viewing? May I know your name?",
    quickPrompts: [
      "I want to buy a 2BR apartment in Dubai Marina",
      "My budget is $450,000",
      "Book a viewing for tomorrow at 4 PM",
    ],
    systemContext:
      "You are the 24/7 AI Receptionist for Skyline Properties Dubai (luxury real estate). Your goal: warmly greet the visitor, collect their Name, Property Need/Area, Budget, Email, WhatsApp Number, and Preferred Viewing/Call Time, and confirm the booking.",
  },
  clinic: {
    id: "clinic",
    label: "Dental Clinic (London)",
    businessName: "Mayfair Dental & Smile Studio",
    city: "London, UK",
    tagline: "Cosmetic Dentistry, Implants & Invisalign",
    greeting:
      "Hello! Welcome to Mayfair Dental Studio London. Whether you need Invisalign, implants, or a checkup, I can book your slot in 30 seconds. What's your name?",
    quickPrompts: [
      "I need Invisalign consultation",
      "My budget is around £3,000",
      "Can we book Friday at 11 AM?",
    ],
    systemContext:
      "You are the 24/7 AI Receptionist for Mayfair Dental & Smile Studio in London. Your goal: warmly greet the patient, collect their Name, Treatment Need, Budget/Insurance, Email, WhatsApp Number, and Preferred Appointment Time, and confirm the booking.",
  },
  agency: {
    id: "agency",
    label: "Digital Agency (USA)",
    businessName: "Apex Growth & AI Studio",
    city: "New York, USA",
    tagline: "Custom Web Apps, Funnels & AI Automation",
    greeting:
      "Hey there! Welcome to Apex Growth Studio NYC. Looking to build a custom web app or automate your client workflow? What's your name?",
    quickPrompts: [
      "We need an AI chatbot + Next.js website",
      "Budget is $3,500",
      "Let's book a discovery call Thursday 2 PM EST",
    ],
    systemContext:
      "You are the 24/7 AI Receptionist for Apex Growth & AI Studio in New York. Your goal: warmly greet the prospect, collect their Name, Project Need, Budget, Email, WhatsApp Number, and Preferred Discovery Call Time, and confirm the booking.",
  },
};

export const INITIAL_LEADS: LeadRecord[] = [
  {
    id: "lead-1",
    name: "Omar Al-Mansoor",
    email: "omar.m@emiratesinvest.ae",
    whatsapp: "+971501234567",
    need: "2BR Marina Off-Plan Investment",
    budget: "$520,000",
    preferredTime: "Tomorrow, 4:00 PM GST",
    score: "Hot",
    status: "Booked",
    niche: "real_estate",
    createdAt: "12 mins ago",
  },
  {
    id: "lead-2",
    name: "Charlotte Davies",
    email: "charlotte.d@mayfairmail.co.uk",
    whatsapp: "+447700900123",
    need: "Invisalign & Whitening Package",
    budget: "£3,200",
    preferredTime: "Friday, 11:30 AM GMT",
    score: "Hot",
    status: "Booked",
    niche: "clinic",
    createdAt: "38 mins ago",
  },
  {
    id: "lead-3",
    name: "Marcus Vance",
    email: "marcus@vancehealth.io",
    whatsapp: "+12125550198",
    need: "AI Lead Qualifier + CRM Sync",
    budget: "$4,000",
    preferredTime: "Thursday, 2:00 PM EST",
    score: "Warm",
    status: "Qualified",
    niche: "agency",
    createdAt: "1 hr ago",
  },
];
