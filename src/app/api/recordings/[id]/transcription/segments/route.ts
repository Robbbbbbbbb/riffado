import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { transcriptions } from "@/db/schema";
import { requireApiSession } from "@/lib/auth-server";
import { decryptJsonField } from "@/lib/encryption/fields";
import { apiHandler } from "@/lib/errors";
import type { TranscriptSegment } from "@/types/transcription";

type IdContext = { params: Promise<{ id: string }> };

/**
 * Speaker segments of the user's own transcript (`?source=mixed` for the
 * edited copy), or null when it has none. Loaded per recording so word
 * timings stay out of the library payload.
 */
export const GET = apiHandler<IdContext>(async (request, context) => {
    const session = await requireApiSession(request);
    const { id } = await (context as IdContext).params;
    const source =
        new URL(request.url).searchParams.get("source") === "mixed"
            ? "mixed"
            : "riffado";

    const [row] = await db
        .select({ segments: transcriptions.segments })
        .from(transcriptions)
        .where(
            and(
                eq(transcriptions.recordingId, id),
                eq(transcriptions.userId, session.user.id),
                eq(transcriptions.source, source),
            ),
        )
        .limit(1);

    return NextResponse.json({
        segments: decryptJsonField<TranscriptSegment[]>(row?.segments),
    });
});
