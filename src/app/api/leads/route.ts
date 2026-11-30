import { NextResponse } from "next/server";
import { listLeads } from "@/lib/db";

export async function GET() {
  try {
    const data = await listLeads();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to load leads" }, { status: 500 });
  }
}
