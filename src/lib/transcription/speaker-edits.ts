import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { recordings, transcriptions } from "@/db/schema";
import {
    decryptJsonField,
    encryptJsonField,
    encryptText,
} from "@/lib/encryption/fields";
import { AppError, ErrorCode } from "@/lib/errors";
import { formatSegments } from "@/lib/transcription/segments-view";
import type { SpeakerEdit, TranscriptSegment } from "@/types/transcription";

/**
 * Apply a rename or reassignment to a copy of the segments. Returns null
 * when the edit no longer matches them.
 */
export function applySpeakerEdit(
    segments: TranscriptSegment[],
    edit: SpeakerEdit,
): TranscriptSegment[] | null {
    if (edit.action === "rename") {
        if (!segments.some((s) => s.speaker === edit.speaker)) return null;
        return segments.map((s) =>
            s.speaker === edit.speaker ? { ...s, speaker: edit.name } : s,
        );
    }
    const end = edit.start + edit.count;
    const target = segments.slice(edit.start, end);
    if (
        target.length !== edit.count ||
        target.some((s) => s.speaker !== edit.speaker)
    ) {
        return null;
    }
    return segments.map((s, i) =>
        i >= edit.start && i < end ? { ...s, speaker: edit.name } : s,
    );
}

/**
 * Save a speaker edit in the recording's `mixed` transcript, creating it
 * from the user's own transcript on first edit. The original row is never
 * written.
 */
export async function saveSpeakerEdit(
    userId: string,
    recordingId: string,
    edit: SpeakerEdit,
): Promise<void> {
    await db.transaction(async (tx) => {
        // Locking the recording serialises concurrent edits and deletes.
        const [recording] = await tx
            .select({ id: recordings.id })
            .from(recordings)
            .where(
                and(
                    eq(recordings.id, recordingId),
                    eq(recordings.userId, userId),
                    isNull(recordings.deletedAt),
                ),
            )
            .for("update")
            .limit(1);
        if (!recording) {
            throw new AppError(
                ErrorCode.RECORDING_NOT_FOUND,
                "Recording not found",
                404,
            );
        }

        const rows = await tx
            .select()
            .from(transcriptions)
            .where(
                and(
                    eq(transcriptions.recordingId, recordingId),
                    eq(transcriptions.userId, userId),
                    inArray(transcriptions.source, ["riffado", "mixed"]),
                ),
            );
        const edited = rows.find((row) => row.source === "mixed");
        const base = edited ?? rows.find((row) => row.source === "riffado");
        const segments = decryptJsonField<TranscriptSegment[]>(base?.segments);
        if (!base || !segments) {
            throw new AppError(
                ErrorCode.NOT_FOUND,
                "This transcript has no speaker segments. Transcribe it again.",
                404,
            );
        }

        const next = applySpeakerEdit(segments, edit);
        if (!next) {
            throw new AppError(
                ErrorCode.INVALID_INPUT,
                "The transcript changed. Reload and try again.",
                409,
            );
        }
        const values = {
            text: encryptText(formatSegments(next)),
            segments: encryptJsonField(next),
        };

        if (edited) {
            await tx
                .update(transcriptions)
                .set(values)
                .where(
                    and(
                        eq(transcriptions.id, edited.id),
                        eq(transcriptions.userId, userId),
                    ),
                );
        } else {
            await tx.insert(transcriptions).values({
                ...values,
                recordingId,
                userId,
                source: "mixed",
                detectedLanguage: base.detectedLanguage,
                transcriptionType: base.transcriptionType,
                provider: base.provider,
                model: base.model,
            });
        }

        await tx
            .update(recordings)
            .set({ updatedAt: new Date() })
            .where(
                and(
                    eq(recordings.id, recordingId),
                    eq(recordings.userId, userId),
                ),
            );
    });
}
