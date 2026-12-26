import { describe, expect, it } from "vitest";
import { findPreset } from "@/lib/ai/provider-presets";
import { transcriptionSupport } from "@/lib/transcription/capabilities";

const report = (
    provider: string,
    model: string,
    declared?: Parameters<typeof transcriptionSupport>[2],
) => {
    const preset = findPreset(provider);
    if (!preset) throw new Error(`no preset ${provider}`);
    return transcriptionSupport(preset, model, declared);
};

const everything = {
    diarization: true,
    word_timestamps: true,
    num_speakers: true,
};

describe("transcription model support", () => {
    it("is full only when the server declares everything", () => {
        expect(report("Custom", "large-diarize", everything).status).toBe(
            "full",
        );
        expect(
            report("Custom", "large-diarize", {
                ...everything,
                word_timestamps: false,
            }).notes,
        ).toEqual([expect.stringContaining("word timestamps")]);
    });

    it("cannot tell when the server says nothing", () => {
        expect(report("Custom", "large-diarize").status).toBe("unverified");
    });

    it("flags models the app would not ask for speakers", () => {
        expect(report("Custom", "large-v3", everything).status).toBe("partial");
        expect(report("OpenAI", "gpt-4o-transcribe-diarize").notes[0]).toMatch(
            /word timestamps/,
        );
    });
});
