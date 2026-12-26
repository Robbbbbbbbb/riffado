import { and, eq, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AskChat } from "@/components/ask/ask-chat";
import { db } from "@/db";
import { recordings } from "@/db/schema";
import { requireAuth } from "@/lib/auth-server";
import { decryptText } from "@/lib/encryption/fields";

export const metadata: Metadata = { title: "Ask" };

interface AskPageProps {
    searchParams: Promise<{ recording?: string }>;
}

export default async function AskPage({ searchParams }: AskPageProps) {
    const session = await requireAuth();
    const { recording: recordingId } = await searchParams;

    let recording: { id: string; title: string } | null = null;
    if (recordingId) {
        const [row] = await db
            .select({ id: recordings.id, filename: recordings.filename })
            .from(recordings)
            .where(
                and(
                    eq(recordings.id, recordingId),
                    eq(recordings.userId, session.user.id),
                    isNull(recordings.deletedAt),
                ),
            )
            .limit(1);
        if (!row) notFound();
        recording = { id: row.id, title: decryptText(row.filename) };
    }

    return <AskChat key={recording?.id ?? "all"} recording={recording} />;
}
