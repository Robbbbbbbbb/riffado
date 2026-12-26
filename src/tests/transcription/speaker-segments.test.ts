import type { OpenAI } from "openai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { transcodeToMp3, transcodeToMp3Segments, transaction } = vi.hoisted(
    () => ({
        transcodeToMp3: vi.fn(),
        transcodeToMp3Segments: vi.fn(),
        transaction: vi.fn(),
    }),
);

vi.mock("@/lib/transcription/ffmpeg", () => ({
    transcodeToMp3,
    transcodeToMp3Segments,
}));
vi.mock("@/db", () => ({ db: { transaction } }));
vi.mock("@/lib/encryption/fields", () => ({
    encryptText: (value: string) => `enc:${value}`,
    encryptJsonField: (value: unknown) => ({ c: JSON.stringify(value) }),
}));

import { transcribeOpenAIDiarized } from "@/lib/transcription/openai-diarized-transcribe";
import { upsertTranscription } from "@/lib/transcription/persist";

const create = vi.fn();
const client = {
    audio: { transcriptions: { create } },
} as unknown as OpenAI;

function transcribe(model: string, durationMs: number) {
    return transcribeOpenAIDiarized({
        client,
        model,
        audioBuffer: Buffer.from("audio"),
        durationMs,
        filename: "meeting.ogg",
        timeoutMs: 10_000,
    });
}

describe("speaker segments from a diarizing server", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        transcodeToMp3.mockResolvedValue(Buffer.from("mp3"));
    });

    it("keeps each segment with its end time and word timings", async () => {
        create.mockResolvedValue({
            segments: [
                {
                    speaker: "SPEAKER_01",
                    start: 1,
                    end: 2,
                    text: " Hello",
                    words: [
                        { word: "Hello", start: 1, end: 2, score: 0.9 },
                        { word: "broken" },
                    ],
                },
                { speaker: "SPEAKER_01", start: 2, end: 3, text: "again" },
                { speaker: "SPEAKER_00", start: 4, end: 5, text: "Hi" },
            ],
        });

        const result = await transcribe("whisperx-diarize", 10_000);

        expect(result.segments).toEqual([
            {
                speaker: "Speaker 1",
                start: 1,
                end: 2,
                text: "Hello",
                words: [{ word: "Hello", start: 1, end: 2 }],
            },
            { speaker: "Speaker 1", start: 2, end: 3, text: "again" },
            { speaker: "Speaker 2", start: 4, end: 5, text: "Hi" },
        ]);
        expect(result.text).toBe(
            "[00:01] Speaker 1\nHello again\n\n[00:04] Speaker 2\nHi",
        );
    });

    it("sends a long recording whole to a self-hosted model", async () => {
        create.mockResolvedValue({ segments: [] });

        await transcribe("whisperx-diarize", 3 * 60 * 60 * 1000);

        expect(create).toHaveBeenCalledTimes(1);
        expect(transcodeToMp3Segments).not.toHaveBeenCalled();
    });

    it("offsets segment and word times in chunked OpenAI audio", async () => {
        transcodeToMp3Segments.mockImplementation(async function* () {
            yield { buffer: Buffer.from("1"), index: 0, count: 2 };
            yield { buffer: Buffer.from("2"), index: 1, count: 2 };
        });
        create.mockResolvedValue({
            segments: [
                {
                    speaker: "A",
                    start: 1,
                    end: 2,
                    text: "Part",
                    words: [{ word: "Part", start: 1, end: 2 }],
                },
            ],
        });

        const result = await transcribe("gpt-4o-transcribe-diarize", 2_000_000);

        expect(result.segments[1]).toEqual({
            speaker: "Speaker 1 · Part 2",
            start: 1001,
            end: 1002,
            text: "Part",
            words: [{ word: "Part", start: 1001, end: 1002 }],
        });
    });
});

describe("storing speaker segments", () => {
    const set = vi.fn(() => ({ where: vi.fn() }));
    const values = vi.fn();
    const remove = vi.fn();

    function mockRows(...rows: unknown[][]) {
        transaction.mockImplementation(async (run) => {
            let call = 0;
            const query = {
                from: () => query,
                where: () => query,
                for: () => query,
                limit: async () => rows[call++] ?? [],
            };
            await run({
                select: () => query,
                update: () => ({ set }),
                insert: () => ({ values }),
                delete: () => ({ where: remove }),
            });
        });
    }

    const base = {
        userId: "user-1",
        recordingId: "rec-1",
        text: "Hello",
        detectedLanguage: null,
        source: "riffado" as const,
        provider: "Custom",
        model: "whisperx-diarize",
    };

    beforeEach(() => vi.clearAllMocks());

    it("encrypts the segments of a new transcript", async () => {
        mockRows([{ deletedAt: null }], []);
        const segments = [
            { speaker: "Speaker 1", start: 0, end: 1, text: "Hello" },
        ];

        await upsertTranscription({ ...base, segments });

        expect(values).toHaveBeenCalledWith(
            expect.objectContaining({
                segments: { c: JSON.stringify(segments) },
            }),
        );
    });

    it("clears stale segments when a re-run returns none", async () => {
        mockRows([{ deletedAt: null }], [{ id: "tr-1" }]);

        await upsertTranscription(base);

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({ segments: null }),
        );
        // A new original also discards the edited copy.
        expect(remove).toHaveBeenCalledTimes(1);
    });
});
