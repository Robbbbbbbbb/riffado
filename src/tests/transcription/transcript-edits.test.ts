import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/encryption/fields", () => ({}));
vi.mock("@/lib/errors", () => ({ AppError: Error, ErrorCode: {} }));

import { splitTranscripts } from "@/lib/export/split-transcripts";
import { buildTranscriptionParams } from "@/lib/transcription/format";
import { resolvePrimaryTranscript } from "@/lib/transcription/primary-transcript";
import { retimeBlock } from "@/lib/transcription/retime";
import {
    formatSegments,
    listSpeakers,
} from "@/lib/transcription/segments-view";
import { applyTranscriptEdit } from "@/lib/transcription/transcript-edits";
import type { TranscriptSegment } from "@/types/transcription";

const segments: TranscriptSegment[] = [
    { speaker: "Speaker 1", start: 1, end: 2, text: "Hello." },
    { speaker: "Speaker 2", start: 3, end: 4, text: "Hi." },
    { speaker: "Speaker 1", start: 65, end: 66, text: "Bye." },
];

describe("transcript edits", () => {
    it("renames a speaker everywhere without touching the input", () => {
        const next = applyTranscriptEdit(segments, {
            action: "rename",
            speaker: "Speaker 1",
            name: "Jean",
        });

        expect(next?.map((s) => s.speaker)).toEqual([
            "Jean",
            "Speaker 2",
            "Jean",
        ]);
        expect(segments[0].speaker).toBe("Speaker 1");
    });

    it("moves one block and rewrites the transcript text", () => {
        const next = applyTranscriptEdit(segments, {
            action: "reassign",
            start: 1,
            count: 1,
            speaker: "Speaker 2",
            name: "Speaker 1",
        });

        expect(listSpeakers(next ?? [])).toEqual(["Speaker 1"]);
        expect(formatSegments(next ?? [])).toBe(
            "[00:01] Speaker 1\nHello. Hi. Bye.",
        );
    });

    it("rejects an edit made against a transcript that has changed", () => {
        expect(
            applyTranscriptEdit(segments, {
                action: "reassign",
                start: 0,
                count: 2,
                speaker: "Speaker 1",
                name: "Jean",
            }),
        ).toBeNull();
    });

    it("makes the edited copy primary and exports it beside the original", () => {
        const rows = ["plaud", "mixed", "riffado"].map((source) => ({
            source,
            recordingId: "rec-1",
        }));

        expect(resolvePrimaryTranscript(rows, "plaud")?.source).toBe("mixed");
        const { originals, edits } = splitTranscripts(rows);
        expect(originals.get("rec-1")?.source).toBe("riffado");
        expect(edits.get("rec-1")?.source).toBe("mixed");
    });

    it("sends the speaker count to self-hosted models only", () => {
        const params = (model: string) =>
            buildTranscriptionParams({
                file: new File([], "a.mp3"),
                model,
                responseFormat: "diarized_json",
                numSpeakers: 3,
            });

        expect(params("whisperx-diarize")).toMatchObject({ num_speakers: 3 });
        expect(params("gpt-4o-transcribe-diarize")).not.toHaveProperty(
            "num_speakers",
        );
    });
});

describe("editing a block's text", () => {
    const block: TranscriptSegment[] = [
        {
            speaker: "Jean",
            start: 1,
            end: 5,
            text: "Well done Gene.",
            words: [
                { word: "Well", start: 1, end: 2 },
                { word: "done", start: 2, end: 3 },
                { word: "Gene.", start: 4, end: 5 },
            ],
        },
    ];

    it("keeps the timings of words that survive", () => {
        const [segment] = retimeBlock(block, "Well done, Jean.");

        expect(segment.text).toBe("Well done, Jean.");
        expect(segment.words).toEqual([
            { word: "Well", start: 1, end: 2 },
            { word: "done,", start: 2, end: 3 },
            { word: "Jean.", start: 3, end: 5 },
        ]);
    });

    it("times inserted words between their neighbours", () => {
        const [segment] = retimeBlock(block, "Well done very Gene.");

        expect(segment.words?.[2]).toEqual({
            word: "very",
            start: 3,
            end: 4,
        });
        expect(segment.words?.[3].start).toBe(4);
    });

    it("refuses an edit made against older text", () => {
        expect(
            applyTranscriptEdit(block, {
                action: "text",
                start: 0,
                count: 1,
                speaker: "Jean",
                expected: "something else",
                text: "New",
            }),
        ).toBeNull();
    });
});
