import { NextResponse } from "next/server";
import { getSourcesHealth } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const report = await getSourcesHealth();
  return NextResponse.json(report);
}
