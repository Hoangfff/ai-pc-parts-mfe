import { ProductDetailPageShell } from "../../../components/ProductDetailPageShell";

export default async function ProductDetailRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const initialEmbedded = sp?.embed === "1";
  return <ProductDetailPageShell productId={id} initialEmbedded={initialEmbedded} />;
}
