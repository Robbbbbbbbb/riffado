import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/encryption/fields", () => ({ decryptText: (t: string) => t }));

import { numberCitations } from "@/lib/ask/citations";
import { type LibraryRecording, toPassages } from "@/lib/library/library";
import { rankPassages } from "@/lib/library/search";
import { runLibraryTool } from "@/lib/library/tools";

const recording = (
    id: string,
    date: string,
    transcript: string,
): LibraryRecording => ({
    id,
    title: `Meeting ${id}`,
    date: new Date(date),
    durationSeconds: 600,
    transcript,
    summary: "",
});

const library = [
    recording(
        "b",
        "2026-12-20T15:00:00Z",
        "[00:05] Speaker 1\nThe firewall budgets were approved.\n\n[01:10] Speaker 2\nLunch is at noon.",
    ),
    recording("a", "2026-11-02T15:00:00Z", "SPEAKER_00: Backups ran fine."),
];
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const run = (name: string, args: Record<string, unknown>) =>
    runLibraryTool(library, name, args, dayOf) as Record<string, never>;

describe("library search", () => {
    it("finds the passage with the query words, plural or not", () => {
        const found = rankPassages(
            library.flatMap(toPassages),
            "what did we say about the firewall budget?",
            new Map(),
            5,
        );
        expect(found).toHaveLength(1);
        expect(found[0]).toMatchObject({
            recordingId: "b",
            time: "00:05",
            speaker: "Speaker 1",
        });
    });

    it("returns refs and honours the date range", () => {
        expect(run("search_transcripts", { query: "firewall" })).toMatchObject({
            results: [{ ref: "b@00:05", date: "2026-12-20" }],
        });
        expect(
            run("search_transcripts", {
                query: "firewall",
                before: "2026-11-30",
            }),
        ).toEqual({ results: [] });
        expect(run("list_recordings", { after: "2026-12-01" })).toMatchObject({
            total: 1,
        });
    });

    it("reports bad calls instead of throwing", () => {
        expect(run("search_transcripts", {})).toHaveProperty("error");
        expect(run("get_transcript", { recording_id: "x" })).toHaveProperty(
            "error",
        );
        expect(run("delete_recording", {})).toHaveProperty("error");
    });
});

describe("numberCitations", () => {
    it("numbers sources once and drops unknown or impossible ones", () => {
        const { answer, sources } = numberCitations(
            "Approved [[b@00:05]]. Again [[b@00:05]] [[nope]]. Late [[a@99:00]].",
            library,
        );
        expect(answer).toBe("Approved [1]. Again [1]. Late [2].");
        expect(sources.map((s) => [s.recordingId, s.seconds])).toEqual([
            ["b", 5],
            ["a", null],
        ]);
    });
});
