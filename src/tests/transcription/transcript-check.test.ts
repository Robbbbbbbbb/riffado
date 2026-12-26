import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/transcription/transcript-edits", () => ({}));
vi.mock("@/lib/errors", () => ({ AppError: Error, ErrorCode: {} }));
vi.mock("@/lib/ai/enhancement-client", () => ({
    getEnhancementClient: vi.fn(),
}));

import { applyFixes } from "@/lib/transcription/transcript-check";
import type { TranscriptSegment } from "@/types/transcription";

function segment(
    speaker: string,
    start: number,
    text: string,
): TranscriptSegment {
    const words = text
        .split(" ")
        .map((word, i) => ({ word, start: start + i, end: start + i + 1 }));
    return { speaker, start, end: start + words.length, text, words };
}

const segments = [
    segment("Speaker 1", 0, "We're"),
    segment("Speaker 2", 1, "coming, buddy. I"),
    segment("Speaker 1", 4, "know, well done Gene."),
];

describe("applying transcript check fixes", () => {
    it("moves words to another speaker and keeps their timings", () => {
        const result = applyFixes(segments, [
            { turn: 1, type: "speaker", text: "I", speaker: "Speaker 1" },
        ]);

        expect(result.segments.map((s) => [s.speaker, s.text])).toEqual([
            ["Speaker 1", "We're"],
            ["Speaker 2", "coming, buddy."],
            ["Speaker 1", "I"],
            ["Speaker 1", "know, well done Gene."],
        ]);
        expect(result.segments[2].words).toEqual([
            { word: "I", start: 3, end: 4 },
        ]);
        expect(result.changes).toHaveLength(1);
    });

    it("corrects a misheard word", () => {
        const result = applyFixes(segments, [
            { turn: 2, type: "text", text: "Gene.", replacement: "Jean." },
        ]);

        expect(result.segments[2].text).toBe("know, well done Jean.");
        expect(result.segments[2].words?.[3]).toEqual({
            word: "Jean.",
            start: 7,
            end: 8,
        });
    });

    it("ignores proposals that do not fit the transcript", () => {
        const result = applyFixes(segments, [
            { turn: 0, type: "text", text: "Gene.", replacement: "Jean." },
            { turn: 2, type: "speaker", text: "know", speaker: "Speaker 9" },
            {
                turn: 2,
                type: "text",
                text: "done",
                replacement: "a whole new sentence here",
            },
        ]);

        expect(result.changes).toEqual([]);
        expect(result.segments).toBe(segments);
    });
});
