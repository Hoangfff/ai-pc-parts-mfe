import { Suspense } from "react";
import { ShoppingShell } from "../components/ShoppingShell";

export default async function ShoppingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialEmbedded = sp?.embed === "1";

  return (
    <Suspense fallback={<div style={{ padding: "2rem", color: "#a1a1b0" }}>Loading store...</div>}>
      <ShoppingShell initialEmbedded={initialEmbedded} />
    </Suspense>
  );
}
