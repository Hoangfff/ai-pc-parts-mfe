import { EditProfileView } from "../../components/EditProfileView";

export default async function EditProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialEmbedded = sp?.embed === "1";
  return <EditProfileView initialEmbedded={initialEmbedded} />;
}
