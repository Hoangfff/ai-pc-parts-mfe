import { NextResponse } from "next/server";
import { listCategories, simulateDelay } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET() {
  await simulateDelay(120);
  return NextResponse.json({ categories: listCategories() });
}
