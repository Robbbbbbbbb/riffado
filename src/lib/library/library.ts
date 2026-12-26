import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
    aiEnhancements,
    recordings,
    transcriptions,
    userSettings,
} from "@/db/schema";
import { decryptText } from "@/lib/encryption/fields";
import type { Passage } from "@/lib/library/search";
import { parseTranscript } from "@/lib/transcription/parse-transcript";
import { resolvePrimaryTranscript } from "@/lib/transcription/primary-transcript";

/** One recording as search and the agents see it. */
export interface LibraryRecording {
    id: string;
    title: string;
    date: Date;
    durationSeconds: number;
    /** Empty when it hasn't been transcribed. */
    transcript: string;
    summary: string;
}

const PASSAGE_WORDS = 120;

/**
 * The user's recordings, newest first, with their primary transcript and
 * summary. Everything is decrypted here: encrypted text can't be searched
 * in the database.
 */
export async function loadLibrary(userId: string): Promise<LibraryRecording[]> {
    const [rows, transcriptRows, summaryRows, [settings]] = await Promise.all([
        db
            .select({
                id: recordings.id,
                filename: recordings.filename,
                startTime: recordings.startTime,
                duration: recordings.duration,
            })
            .from(recordings)
            .where(
                and(
                    eq(recordings.userId, userId),
                    isNull(recordings.deletedAt),
                ),
            )
            .orderBy(desc(recordings.startTime)),
        db
            .select({
                recordingId: transcriptions.recordingId,
                source: transcriptions.source,
                text: transcriptions.text,
            })
            .from(transcriptions)
            .where(eq(transcriptions.userId, userId)),
        db
            .select({
                recordingId: aiEnhancements.recordingId,
                summary: aiEnhancements.summary,
            })
            .from(aiEnhancements)
            .where(eq(aiEnhancements.userId, userId)),
        db
            .select({ preferred: userSettings.preferredTranscriptSource })
            .from(userSettings)
            .where(eq(userSettings.userId, userId))
            .limit(1),
    ]);

    const transcripts = new Map<string, typeof transcriptRows>();
    for (const row of transcriptRows) {
        const list = transcripts.get(row.recordingId) ?? [];
        list.push(row);
        transcripts.set(row.recordingId, list);
    }
    const summaries = new Map(
        summaryRows.map((row) => [row.recordingId, row.summary]),
    );

    return rows.map((row) => {
        const primary = resolvePrimaryTranscript(
            transcripts.get(row.id) ?? [],
            settings?.preferred ?? "plaud",
        );
        const summary = summaries.get(row.id);
        return {
            id: row.id,
            title: decryptText(row.filename),
            date: row.startTime,
            durationSeconds: Math.round(row.duration / 1000),
            transcript: primary ? decryptText(primary.text) : "",
            summary: summary ? decryptText(summary) : "",
        };
    });
}

/** Cut a recording's text into passages small enough to quote. */
export function toPassages(recording: LibraryRecording): Passage[] {
    const passages: Passage[] = [];
    const add = (time: string | null, speaker: string | null, text: string) => {
        const words = text.split(/\s+/).filter(Boolean);
        for (let i = 0; i < words.length; i += PASSAGE_WORDS) {
            passages.push({
                recordingId: recording.id,
                time,
                speaker,
                text: words.slice(i, i + PASSAGE_WORDS).join(" "),
            });
        }
    };
    for (const block of parseTranscript(recording.transcript)) {
        add(block.time, block.speaker, block.text);
    }
    if (recording.summary) add(null, "Summary", recording.summary);
    return passages;
}
