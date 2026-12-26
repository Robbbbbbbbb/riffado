import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/db", () => ({ db: {} }));

import { groupTurns } from "@/lib/transcription/segments-view";
import { applyTranscriptEdit } from "@/lib/transcription/transcript-edits";
import type { TranscriptSegment } from "@/types/transcription";

const segment = (
    speaker: string,
    from: number,
    text: string,
): TranscriptSegment => {
    const words = text.split(" ").map((word, i) => ({
        word,
        start: from + i,
        end: from + i + 1,
    }));
    return { speaker, start: from, end: from + words.length, text, words };
};

const segments = [
    segment("Speaker 2", 0, "Are you going? Um,"),
    segment("Speaker 1", 4, "no?"),
];

describe("moving words to another speaker", () => {
    it("splits a segment and joins the words to the next turn", () => {
        const next = applyTranscriptEdit(segments, {
            action: "move",
            from: { segment: 0, word: 3 },
            to: { segment: 0, word: 3 },
            name: "Speaker 1",
            expected: "Um,",
        });
        expect(
            groupTurns(next ?? []).map((turn) => [
                turn.speaker,
                turn.segments.map((s) => s.text).join(" "),
            ]),
        ).toEqual([
            ["Speaker 2", "Are you going?"],
            ["Speaker 1", "Um, no?"],
        ]);
        expect(next?.[1]).toMatchObject({ start: 3, end: 4 });
    });

    it("moves a run that crosses segments", () => {
        const next = applyTranscriptEdit(segments, {
            action: "move",
            from: { segment: 0, word: 2 },
            to: { segment: 1, word: 0 },
            name: "Speaker 3",
            expected: "going? Um, no?",
        });
        expect(next?.map((s) => [s.speaker, s.text])).toEqual([
            ["Speaker 2", "Are you"],
            ["Speaker 3", "going? Um,"],
            ["Speaker 3", "no?"],
        ]);
    });

    it("refuses a stale or impossible selection", () => {
        const move = {
            action: "move" as const,
            from: { segment: 0, word: 3 },
            to: { segment: 0, word: 3 },
            name: "Speaker 1",
            expected: "Uh,",
        };
        expect(applyTranscriptEdit(segments, move)).toBeNull();
        expect(
            applyTranscriptEdit(segments, {
                ...move,
                to: { segment: 9, word: 0 },
            }),
        ).toBeNull();
    });
});
