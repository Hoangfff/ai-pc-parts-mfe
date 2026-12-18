import { Suspense } from "react";
import { ShoppingShell } from "../components/ShoppingShell";

export default function ShoppingPage() {
  return (
    <Suspense fallback={<div style={{ padding: "2rem", color: "#a1a1b0" }}>Loading store...</div>}>
      <ShoppingShell />
    </Suspense>
  );
}
