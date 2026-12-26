// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingTranscriptTab } from "@/components/recording/recording-transcript";
import { groupTurns, snippetAt } from "@/lib/transcription/segments-view";
import type { TranscriptSegment } from "@/types/transcription";

const segments: TranscriptSegment[] = [
    {
        speaker: "Speaker 1",
        start: 1.5,
        end: 3,
        text: "Good morning.",
        words: [
            { word: "Good", start: 1.5, end: 2 },
            { word: "morning.", start: 2.25, end: 3 },
        ],
    },
    { speaker: "Speaker 1", start: 3, end: 4, text: "Ready?" },
    { speaker: "Speaker 2", start: 20, end: 21, text: "Yes." },
];

afterEach(cleanup);

function renderTab(onPlayFrom: (seconds: number) => void) {
    render(
        <RecordingTranscriptTab
            transcripts={[]}
            active={{ source: "riffado", text: "Good morning. Ready? Yes." }}
            segments={segments}
            onSelectSource={vi.fn()}
            onPlayFrom={onPlayFrom}
            isTranscribing={false}
            browserPhase="idle"
            browserBusy={false}
            providerState="ready"
            onTranscribe={vi.fn()}
            onTranscribeInBrowser={vi.fn()}
        />,
    );
}

describe("transcript linked to audio", () => {
    it("plays from the start of a clicked word", () => {
        const onPlayFrom = vi.fn();
        renderTab(onPlayFrom);

        fireEvent.click(screen.getByText("morning."));

        expect(onPlayFrom).toHaveBeenCalledWith(2.25);
    });

    it("plays a segment without word timings from its start", () => {
        const onPlayFrom = vi.fn();
        renderTab(onPlayFrom);

        fireEvent.click(screen.getByText("Ready?"));

        expect(onPlayFrom).toHaveBeenCalledWith(3);
    });

    it("groups consecutive segments of one speaker", () => {
        expect(groupTurns(segments).map((t) => t.segments.length)).toEqual([
            2, 1,
        ]);
    });

    it("gives a snippet near speech and none in silence", () => {
        expect(snippetAt(segments, 1.6)).toEqual({
            speaker: "Speaker 1",
            text: "Good morning.",
        });
        expect(snippetAt(segments, 20.5)?.text).toBe("Yes.");
        expect(snippetAt(segments, 12)).toBeNull();
    });
});
