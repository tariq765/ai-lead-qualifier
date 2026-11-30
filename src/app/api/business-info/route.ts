import { NextRequest, NextResponse } from "next/server";
import { getBusinessInfo, saveBusinessInfo } from "@/lib/db";
import { isValidNiche, type NicheId } from "@/lib/niches";

export async function GET(req: NextRequest) {
  try {
    const nicheParam = req.nextUrl.searchParams.get("niche");
    const niche: NicheId = isValidNiche(nicheParam) ? nicheParam : "real_estate";
    const data = await getBusinessInfo(niche);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to load business info" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const niche: NicheId = isValidNiche(body.niche) ? body.niche : "real_estate";
    const info = String(body.info || "").trim();
    const storage = await saveBusinessInfo(niche, info);
    return NextResponse.json({ ok: true, storage });
  } catch {
    return NextResponse.json({ error: "Failed to save business info" }, { status: 500 });
  }
}
