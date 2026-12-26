import { ProfileView } from "../components/ProfileView";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialEmbedded = sp?.embed === "1";
  return <ProfileView initialEmbedded={initialEmbedded} />;
}
