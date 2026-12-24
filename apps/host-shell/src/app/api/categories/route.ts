import { NextResponse } from "next/server";
import { listCategories } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ categories: listCategories() });
}
