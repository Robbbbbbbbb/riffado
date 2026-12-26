import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { recordings, transcriptions } from "@/db/schema";
import {
    decryptJsonField,
    encryptJsonField,
    encryptText,
} from "@/lib/encryption/fields";
import { AppError, ErrorCode } from "@/lib/errors";
import { retimeBlock } from "@/lib/transcription/retime";
import { formatSegments } from "@/lib/transcription/segments-view";
import type { TranscriptEdit, TranscriptSegment } from "@/types/transcription";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Locking the recording serialises concurrent edits and deletes.
async function lockRecording(
    tx: Transaction,
    userId: string,
    recordingId: string,
): Promise<void> {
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
}

async function touchRecording(
    tx: Transaction,
    userId: string,
    recordingId: string,
): Promise<void> {
    await tx
        .update(recordings)
        .set({ updatedAt: new Date() })
        .where(
            and(eq(recordings.id, recordingId), eq(recordings.userId, userId)),
        );
}

/**
 * Give a run of words to a speaker, splitting segments at its edges. A
 * segment without word timings moves whole.
 */
function moveWords(
    segments: TranscriptSegment[],
    { from, to, name, expected }: Extract<TranscriptEdit, { action: "move" }>,
): TranscriptSegment[] | null {
    if (to.segment >= segments.length || from.segment > to.segment) return null;
    const moved: string[] = [];
    const next: TranscriptSegment[] = [];
    for (const [i, segment] of segments.entries()) {
        if (i < from.segment || i > to.segment) {
            next.push(segment);
            continue;
        }
        const words = segment.words ?? [];
        const units = words.length || 1;
        const first = i === from.segment ? from.word : 0;
        const last = i === to.segment ? to.word : units - 1;
        if (first > last || last >= units) return null;
        if (first === 0 && last === units - 1) {
            moved.push(
                words.length
                    ? words.map((w) => w.word).join(" ")
                    : segment.text,
            );
            next.push({ ...segment, speaker: name });
            continue;
        }
        const piece = (begin: number, end: number, speaker: string) => {
            const part = words.slice(begin, end);
            if (part.length === 0) return;
            next.push({
                speaker,
                start: part[0].start,
                end: part[part.length - 1].end,
                text: part.map((w) => w.word).join(" "),
                words: part,
            });
        };
        moved.push(
            words
                .slice(first, last + 1)
                .map((w) => w.word)
                .join(" "),
        );
        piece(0, first, segment.speaker);
        piece(first, last + 1, name);
        piece(last + 1, units, segment.speaker);
    }
    return moved.join(" ") === expected ? next : null;
}

/**
 * Apply an edit to a copy of the segments. Returns null when it no longer
 * matches them.
 */
export function applyTranscriptEdit(
    segments: TranscriptSegment[],
    edit: TranscriptEdit,
): TranscriptSegment[] | null {
    if (edit.action === "rename") {
        if (!segments.some((s) => s.speaker === edit.speaker)) return null;
        return segments.map((s) =>
            s.speaker === edit.speaker ? { ...s, speaker: edit.name } : s,
        );
    }
    if (edit.action === "move") return moveWords(segments, edit);
    const end = edit.start + edit.count;
    const target = segments.slice(edit.start, end);
    if (
        target.length !== edit.count ||
        target.some((s) => s.speaker !== edit.speaker)
    ) {
        return null;
    }
    if (edit.action === "text") {
        if (target.map((s) => s.text).join(" ") !== edit.expected) return null;
        return [
            ...segments.slice(0, edit.start),
            ...retimeBlock(target, edit.text),
            ...segments.slice(end),
        ];
    }
    return segments.map((s, i) =>
        i >= edit.start && i < end ? { ...s, speaker: edit.name } : s,
    );
}

/** Delete the edited copy, leaving the original as the transcript. */
export async function revertTranscriptEdits(
    userId: string,
    recordingId: string,
): Promise<void> {
    await db.transaction(async (tx) => {
        await lockRecording(tx, userId, recordingId);
        await tx
            .delete(transcriptions)
            .where(
                and(
                    eq(transcriptions.recordingId, recordingId),
                    eq(transcriptions.userId, userId),
                    eq(transcriptions.source, "mixed"),
                ),
            );
        await touchRecording(tx, userId, recordingId);
    });
}

const editableRows = (userId: string, recordingId: string) =>
    and(
        eq(transcriptions.recordingId, recordingId),
        eq(transcriptions.userId, userId),
        inArray(transcriptions.source, ["riffado", "mixed"]),
    );

function pickEditable(rows: (typeof transcriptions.$inferSelect)[]) {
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
    return { edited, base, segments };
}

/** The segments an edit would apply to: the edited copy, or the original. */
export async function readEditableSegments(
    userId: string,
    recordingId: string,
): Promise<TranscriptSegment[]> {
    const [recording] = await db
        .select({ id: recordings.id })
        .from(recordings)
        .where(
            and(
                eq(recordings.id, recordingId),
                eq(recordings.userId, userId),
                isNull(recordings.deletedAt),
            ),
        )
        .limit(1);
    if (!recording) {
        throw new AppError(
            ErrorCode.RECORDING_NOT_FOUND,
            "Recording not found",
            404,
        );
    }
    const rows = await db
        .select()
        .from(transcriptions)
        .where(editableRows(userId, recordingId));
    return pickEditable(rows).segments;
}

/**
 * Change the recording's `mixed` transcript, creating it from the user's own
 * transcript on first change. The original row is never written. `change`
 * returns null when the transcript is not the one it expected.
 */
export async function updateEditedTranscript(
    userId: string,
    recordingId: string,
    change: (segments: TranscriptSegment[]) => TranscriptSegment[] | null,
): Promise<TranscriptSegment[]> {
    return db.transaction(async (tx) => {
        await lockRecording(tx, userId, recordingId);

        const rows = await tx
            .select()
            .from(transcriptions)
            .where(editableRows(userId, recordingId));
        const { edited, base, segments } = pickEditable(rows);

        const next = change(segments);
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

        await touchRecording(tx, userId, recordingId);
        return next;
    });
}

/** Save one hand edit. Returns the edited segments. */
export function saveTranscriptEdit(
    userId: string,
    recordingId: string,
    edit: TranscriptEdit,
): Promise<TranscriptSegment[]> {
    return updateEditedTranscript(userId, recordingId, (segments) =>
        applyTranscriptEdit(segments, edit),
    );
}
