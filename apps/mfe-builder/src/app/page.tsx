import { BuilderShell } from "../components/BuilderShell";

export default async function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialEmbedded = sp?.embed === "1";
  return <BuilderShell initialEmbedded={initialEmbedded} />;
}
