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

/** A change to who said what. `name` is the new speaker label. */
export type SpeakerEdit =
    | { action: "rename"; speaker: string; name: string }
    | {
          action: "reassign";
          /** Index of the first segment to move. */
          start: number;
          count: number;
          /** The label those segments have now. */
          speaker: string;
          name: string;
      };
