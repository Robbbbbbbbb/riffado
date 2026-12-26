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

/** A word's place: its segment, and its index in that segment's words. */
export interface WordPosition {
    segment: number;
    word: number;
}

/** A change to the edited transcript. `name` is the new speaker label. */
export type TranscriptEdit =
    | { action: "rename"; speaker: string; name: string }
    | {
          action: "reassign";
          /** Index of the first segment to move. */
          start: number;
          count: number;
          /** The label those segments have now. */
          speaker: string;
          name: string;
      }
    | {
          action: "move";
          /** First and last word to move, by segment and word index. */
          from: WordPosition;
          to: WordPosition;
          name: string;
          /** The selected words as last seen, so stale edits are refused. */
          expected: string;
      }
    | {
          action: "text";
          start: number;
          count: number;
          speaker: string;
          /** The block's text as last seen, so stale edits are refused. */
          expected: string;
          text: string;
      };

/** One correction the transcript check made. */
export type TranscriptFix =
    | {
          kind: "speaker";
          time: number;
          text: string;
          from: string;
          to: string;
      }
    | { kind: "text"; time: number; from: string; to: string };
