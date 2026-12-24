import { NextRequest, NextResponse } from "next/server";
import type { PrebuiltPc } from "@repo/core-shared";
import { listPrebuiltPcs } from "../../../lib/server-store";

export const dynamic = "force-dynamic";

const VALID_USE_CASES: Array<PrebuiltPc["useCase"]> = ["gaming", "workstation", "budget", "ai"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q") ?? undefined;
  const rawMin = searchParams.get("minPrice");
  const rawMax = searchParams.get("maxPrice");
  const rawUseCase = searchParams.get("useCase");

  const minPrice = rawMin ? Number(rawMin) : undefined;
  const maxPrice = rawMax ? Number(rawMax) : undefined;
  const useCase = VALID_USE_CASES.includes(rawUseCase as PrebuiltPc["useCase"])
    ? (rawUseCase as PrebuiltPc["useCase"])
    : undefined;

  const prebuilts = await listPrebuiltPcs({
    q,
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    useCase,
  });

  return NextResponse.json({
    prebuilts,
    meta: { count: prebuilts.length },
  });
}
