import { redirect } from "next/navigation";

/** Ask is a panel in the Library; old links land there with it open. */
export default async function AskPage({
    searchParams,
}: {
    searchParams: Promise<{ recording?: string }>;
}) {
    const { recording } = await searchParams;
    const open = recording ? `&r=${encodeURIComponent(recording)}` : "";
    redirect(`/dashboard?ask=1${open}`);
}
