import { NextRequest, NextResponse } from "next/server";
import { listLeads } from "@/lib/db";
import { isValidNiche } from "@/lib/niches";

export async function GET(req: NextRequest) {
  try {
    const nicheParam = req.nextUrl.searchParams.get("niche");
    const niche = isValidNiche(nicheParam) ? nicheParam : undefined;
    const data = await listLeads(niche);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to load leads" }, { status: 500 });
  }
}
