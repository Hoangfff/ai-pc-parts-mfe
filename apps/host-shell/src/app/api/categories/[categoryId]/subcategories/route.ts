import { NextResponse } from "next/server";
import { listSubcategories, simulateDelay } from "../../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ categoryId: string }> }
) {
  await simulateDelay(130);
  const { categoryId } = await context.params;
  return NextResponse.json({ subcategories: listSubcategories(categoryId) });
}
