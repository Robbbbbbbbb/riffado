/**
 * Transcription types
 */

export interface TranscriptionResult {
    text: string;
    detectedLanguage: string;
}

/** One timed word of a transcript. Times are seconds from the start of the audio. */
export interface TranscriptWord {
    word: string;
    start: number;
    end: number;
}

/** A stretch of speech by one speaker, as the provider returned it. */
export interface TranscriptSegment {
    /** The label shown in the transcript text, e.g. `Speaker 1`. */
    speaker: string;
    start: number;
    end: number;
    text: string;
    /** Absent when the provider returns no word timings. */
    words?: TranscriptWord[];
}

export type TranscriptionModel =
    | "whisper-tiny"
    | "whisper-base"
    | "whisper-small";
