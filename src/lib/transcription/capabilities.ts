import type { ProviderPreset } from "@/lib/ai/provider-presets";
import { getResponseFormat } from "@/lib/transcription/format";

/** What a speech server says about one of its models, on `/v1/models`. */
export interface ModelCapabilities {
    diarization?: boolean;
    word_timestamps?: boolean;
    num_speakers?: boolean;
}

export interface CapabilityReport {
    status: "full" | "partial" | "unverified";
    /** One line per thing that is missing, with what would provide it. */
    notes: string[];
}

const NEEDS_SERVER =
    "an OpenAI-compatible speech server that returns speaker labels and word timestamps, such as WhisperX, and a model with “diarize” in its name";

/** Whether a transcription model gives the reader everything it can use. */
export function transcriptionSupport(
    preset: ProviderPreset,
    model: string,
    declared?: ModelCapabilities,
): CapabilityReport {
    const partial = (...notes: string[]): CapabilityReport => ({
        status: "partial",
        notes,
    });

    if (preset.transcriptionStyle === "elevenlabs") {
        return partial(
            `Speaker labels appear in the text, but renaming, editing and click-to-seek are off. Those need ${NEEDS_SERVER}.`,
        );
    }
    if (
        preset.transcriptionStyle !== "whisper" ||
        getResponseFormat(model) !== "diarized_json"
    ) {
        return partial(
            `No speaker labels or word timestamps with this model. For both, use ${NEEDS_SERVER}.`,
        );
    }
    if (model.includes("gpt-")) {
        return partial(
            "No word timestamps, so clicking a word can't play it.",
            "The speaker count can't be corrected.",
            `For both, use ${NEEDS_SERVER}.`,
        );
    }
    if (!declared) {
        return {
            status: "unverified",
            notes: [
                "This server doesn't say what it supports. Transcribe a recording to find out: the transcript says if anything is missing.",
            ],
        };
    }

    const notes = [
        declared.diarization
            ? null
            : "No speaker labels: the server needs a diarization model, such as pyannote.",
        declared.word_timestamps
            ? null
            : "No word timestamps: the server needs to return words with each segment.",
        declared.num_speakers
            ? null
            : "The speaker count can't be corrected: the server needs to accept num_speakers.",
    ].filter((note): note is string => note !== null);

    return notes.length > 0
        ? partial(...notes)
        : {
              status: "full",
              notes: ["Supports speaker labels and word timestamps."],
          };
}
