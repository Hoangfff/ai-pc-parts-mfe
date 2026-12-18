import { ProductDetailPageShell } from "../../../components/ProductDetailPageShell";

export default async function ProductDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetailPageShell productId={id} />;
}
