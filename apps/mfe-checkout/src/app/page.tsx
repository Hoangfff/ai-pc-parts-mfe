import { CheckoutShell } from "../components/CheckoutShell";

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialEmbedded = sp?.embed === "1";
  return <CheckoutShell initialEmbedded={initialEmbedded} />;
}
