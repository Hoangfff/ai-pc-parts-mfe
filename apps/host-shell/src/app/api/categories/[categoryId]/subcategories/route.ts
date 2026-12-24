import { NextResponse } from "next/server";
import { listSubcategories } from "../../../../../lib/server-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ categoryId: string }> }
) {
  const { categoryId } = await context.params;
  return NextResponse.json({ subcategories: listSubcategories(categoryId) });
}
