"use client";

import Link from "next/link";
import { Fragment, useRef } from "react";
import {
    type BrowserTranscriptionPhase,
    browserPhaseLabel,
    TranscribeInBrowserButton,
} from "@/components/dashboard/transcribe-in-browser-button";
import { BlockEditor } from "@/components/recording/block-editor";
import {
    countWords,
    languageName,
    transcriptSourceLabel,
} from "@/components/recording/format";
import {
    SpeakerMenu,
    SpeakerPanel,
} from "@/components/recording/speaker-controls";
import {
    type TranscriptCheck,
    TranscriptCheckPanel,
} from "@/components/recording/transcript-check-panel";
import type {
    RecordingTranscript,
    TranscriptionProviderState,
} from "@/components/recording/types";
import { WordMoveMenu } from "@/components/recording/word-move-menu";
import { Button, touchTargetClass } from "@/components/ui/button";
import { FilterGroup } from "@/components/ui/filter-group";
import { StatusLine } from "@/components/ui/status-dot";
import { formatStamp } from "@/lib/format-duration";
import {
    parseTranscript,
    type TranscriptBlock,
} from "@/lib/transcription/parse-transcript";
import {
    groupTurns,
    listSpeakers,
    type SpeakerTurn,
    voiceColor,
} from "@/lib/transcription/segments-view";
import { cn } from "@/lib/utils";
import type { TranscriptEdit, TranscriptSegment } from "@/types/transcription";

// Only the diarization labels this app emits: `SPEAKER_00` (WhisperX),
// `Speaker 1` (Plaud) and the `UNKNOWN` fallback. A generic `Word:`
// pattern would misread lines like `Question: ...` as speaker turns.

/** Seconds for a transcript stamp (`mm:ss` or `h:mm:ss`). */
export function timestampSeconds(stamp: string): number {
    return stamp
        .split(":")
        .reduce((total, part) => total * 60 + Number(part), 0);
}

/** How a recording can be transcribed right now, and the handlers. */
export interface TranscribeOptions {
    isTranscribing: boolean;
    browserPhase: BrowserTranscriptionPhase;
    browserBusy: boolean;
    providerState: TranscriptionProviderState;
    onTranscribe: (numSpeakers?: number) => void;
    onTranscribeInBrowser: () => void;
}

/**
 * The way to get a transcript: progress while one runs, otherwise a
 * line of copy and the transcribe actions. With a provider, Transcribe
 * (server) is the ink primary; without one, Transcribe in browser is,
 * next to a quiet link to add a provider.
 */
export function TranscribePrompt({
    message,
    isTranscribing,
    browserPhase,
    browserBusy,
    providerState,
    onTranscribe,
    onTranscribeInBrowser,
}: TranscribeOptions & { message: string }) {
    if (isTranscribing || browserPhase !== "idle") {
        return (
            <StatusLine tone="working" className="text-ui text-subtle">
                {browserPhase !== "idle"
                    ? browserPhaseLabel(browserPhase)
                    : "Transcribing…"}
            </StatusLine>
        );
    }

    const hasProvider = providerState !== "missing";
    return (
        <div className="flex flex-col items-start gap-4">
            <p className="text-transcript text-subtle">{message}</p>
            <div className="flex flex-wrap gap-2">
                {hasProvider ? (
                    <Button
                        variant="ink"
                        size="compact"
                        onClick={() => onTranscribe()}
                    >
                        Transcribe
                    </Button>
                ) : null}
                <TranscribeInBrowserButton
                    phase={browserPhase}
                    onStart={onTranscribeInBrowser}
                    disabled={browserBusy}
                    variant={hasProvider ? "quiet" : "ink"}
                />
                {hasProvider ? null : (
                    <Button variant="quiet" size="compact" asChild>
                        <Link href="/settings#transcription">
                            Add a provider
                        </Link>
                    </Button>
                )}
            </div>
            <p className="max-w-prose text-small text-muted-foreground">
                In your browser, the audio stays on this device and no API key
                is needed. The first run downloads the Whisper model, about 75
                MB.
            </p>
        </div>
    );
}

interface Props extends TranscribeOptions {
    transcripts: RecordingTranscript[];
    active: RecordingTranscript | undefined;
    onSelectSource: (source: string) => void;
    /**
     * Timed segments of the active transcript; makes its words clickable.
     * Null means it has none, undefined that that isn't known.
     */
    segments?: TranscriptSegment[] | null;
    /** Seeks the player to `seconds` and plays from there. */
    onPlayFrom?: (seconds: number) => void;
    /** Saves a rename or reassignment; speaker controls need it. */
    onEditSpeakers?: (edit: TranscriptEdit) => void;
    /** Text editing; needs `recordingId`. */
    editor?: TextEditing;
    /** Discards the edited copy. */
    onRevert?: () => void;
    /** Model-assisted correction of the edited copy. */
    check?: TranscriptCheck;
}

/** State of the block editor, owned by the reader. */
export interface TextEditing {
    recordingId: string;
    /** Start index of the block being edited, or null. */
    editing: number | null;
    onEdit: (start: number) => void;
    onSaved: (segments: TranscriptSegment[]) => void;
    onClose: (changed: boolean) => void;
}

/** Transcript tab: readable blocks with timestamps, or the way to get one. */
export function RecordingTranscriptTab({
    transcripts,
    active,
    onSelectSource,
    segments,
    onPlayFrom,
    onEditSpeakers,
    editor,
    onRevert,
    check,
    ...transcribe
}: Props) {
    const list = useRef<HTMLOListElement>(null);
    if (
        transcribe.isTranscribing ||
        transcribe.browserPhase !== "idle" ||
        !active?.text
    ) {
        return (
            <TranscribePrompt message="Not transcribed yet" {...transcribe} />
        );
    }

    const turns = segments?.length ? groupTurns(segments) : null;
    const blocks = turns ? turns.map(turnBlock) : parseTranscript(active.text);
    const hasTimes = blocks.some((b) => b.time !== null);
    const words = blocks.reduce((sum, b) => sum + countWords(b.text), 0);
    // Once an edited copy exists, the original is read-only.
    const edited = transcripts.some((t) => t.source === "mixed");
    const canEdit = turns !== null && (active.source === "mixed" || !edited);
    // Speaker changes would move the block out from under an open editor.
    const editable =
        canEdit && onEditSpeakers && editor?.editing == null
            ? onEditSpeakers
            : null;
    const speakers = segments ? listSpeakers(segments) : [];
    const missing =
        segments === null
            ? "This transcript has no speaker labels or word timestamps, so speaker controls, editing and click-to-play are off. To get them, transcribe it again with a speech server that returns both, such as WhisperX, using a model with “diarize” in its name."
            : segments && !segments.some((s) => s.words?.length)
              ? "This transcript has no word timestamps, so clicking a word can't play it. Your speech server needs to return words with each segment, as WhisperX does."
              : null;
    const facts = [
        active.language ? languageName(active.language) : null,
        `${words.toLocaleString("en")} ${words === 1 ? "word" : "words"}`,
        speakers.length > 0
            ? `${speakers.length} ${speakers.length === 1 ? "speaker" : "speakers"}`
            : null,
    ].filter((f): f is string => f !== null);

    return (
        <div className="flex flex-col gap-6">
            {transcripts.length > 1 ? (
                <FilterGroup
                    aria-label="Transcript source"
                    value={active.source}
                    onValueChange={onSelectSource}
                    options={transcripts.map((t) => ({
                        value: t.source,
                        label:
                            edited && t.source === "riffado"
                                ? "Original"
                                : transcriptSourceLabel(t.source),
                    }))}
                />
            ) : null}

            {missing ? (
                <p className="text-small text-muted-foreground">{missing}</p>
            ) : null}

            {canEdit && onEditSpeakers ? (
                <fieldset
                    className="min-w-0 disabled:opacity-50"
                    disabled={!editable}
                >
                    <SpeakerPanel
                        speakers={speakers}
                        onRename={(speaker, name) =>
                            onEditSpeakers({
                                action: "rename",
                                speaker,
                                name,
                            })
                        }
                        onRetranscribe={transcribe.onTranscribe}
                    />
                </fieldset>
            ) : null}

            {canEdit && check ? (
                <TranscriptCheckPanel {...check} disabled={!editable} />
            ) : null}

            {editable && turns ? (
                <WordMoveMenu
                    container={list}
                    speakers={speakers}
                    onMove={editable}
                />
            ) : null}

            {/* biome-ignore lint/a11y/useKeyWithClickEvents: a pointer shortcut; keyboard users play each block from its timestamp button */}
            <ol
                ref={list}
                onContextMenu={(event) => {
                    // Right-clicking a word selects it, which offers the move.
                    const word = (event.target as Element).closest(
                        "[data-segment]",
                    );
                    const selection = window.getSelection();
                    if (!word || !editable || !selection) return;
                    event.preventDefault();
                    if (selection.containsNode(word, true)) return;
                    const range = document.createRange();
                    range.selectNodeContents(word);
                    selection.removeAllRanges();
                    selection.addRange(range);
                }}
                className="flex flex-col gap-4 lg:gap-5"
                onClick={(event) => {
                    const word = (event.target as Element).closest(
                        "[data-start]",
                    );
                    // A click that ends a text selection is not a seek.
                    if (!word || window.getSelection()?.toString()) return;
                    onPlayFrom?.(Number(word.getAttribute("data-start")));
                }}
            >
                {blocks.map((block, i) => {
                    const start = turns
                        ? (segments?.indexOf(turns[i].segments[0]) ?? -1)
                        : -1;
                    const isEditing =
                        canEdit && editor != null && editor.editing === start;
                    return (
                        <li
                            // biome-ignore lint/suspicious/noArrayIndexKey: blocks are re-parsed from the text on every render and never reordered
                            key={i}
                            className="flex gap-3 sm:gap-5"
                        >
                            {hasTimes ? (
                                <div className="w-11 shrink-0 sm:w-13">
                                    {block.time ? (
                                        <TimestampButton
                                            time={block.time}
                                            onPlayFrom={onPlayFrom}
                                        />
                                    ) : null}
                                </div>
                            ) : null}
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-x-2">
                                    {block.speaker && editable && turns ? (
                                        <SpeakerMenu
                                            speaker={block.speaker}
                                            speakers={speakers}
                                            onReassign={(name) =>
                                                editable({
                                                    action: "reassign",
                                                    start,
                                                    count: turns[i].segments
                                                        .length,
                                                    speaker: turns[i].speaker,
                                                    name,
                                                })
                                            }
                                        />
                                    ) : block.speaker ? (
                                        <span
                                            className="pt-1.5 text-small font-semibold text-strong"
                                            style={
                                                speakers.length > 1
                                                    ? {
                                                          color: voiceColor(
                                                              block.speaker,
                                                              speakers,
                                                          ),
                                                      }
                                                    : undefined
                                            }
                                        >
                                            {block.speaker}
                                        </span>
                                    ) : null}
                                    {canEdit && editor?.editing == null ? (
                                        <Button
                                            variant="link"
                                            size="compact"
                                            className="h-auto px-1 pt-1.5 text-muted-foreground underline hover:text-strong"
                                            aria-label={`Edit text at ${block.time}`}
                                            onClick={() =>
                                                editor?.onEdit(start)
                                            }
                                        >
                                            Edit
                                        </Button>
                                    ) : null}
                                </div>
                                {isEditing && turns ? (
                                    <BlockEditor
                                        recordingId={editor.recordingId}
                                        block={{
                                            start,
                                            count: turns[i].segments.length,
                                            speaker: turns[i].speaker,
                                            text: block.text,
                                        }}
                                        onSaved={editor.onSaved}
                                        onClose={editor.onClose}
                                    />
                                ) : block.text ? (
                                    <p
                                        className="text-transcript text-foreground"
                                        onDoubleClick={() => {
                                            if (
                                                canEdit &&
                                                editor?.editing == null
                                            ) {
                                                editor?.onEdit(start);
                                            }
                                        }}
                                    >
                                        {turns && onPlayFrom ? (
                                            <TimedWords
                                                turn={turns[i]}
                                                first={start}
                                            />
                                        ) : (
                                            block.text
                                        )}
                                    </p>
                                ) : null}
                            </div>
                        </li>
                    );
                })}
            </ol>
            {edited && active.source === "mixed" && onRevert ? (
                <Button
                    variant="link"
                    size="compact"
                    className="self-start px-0 text-muted-foreground underline hover:text-strong"
                    disabled={editor?.editing != null}
                    onClick={onRevert}
                >
                    Revert to original
                </Button>
            ) : null}

            <p className="border-t border-border pt-4 text-small text-muted-foreground">
                {facts.join(" · ")}
            </p>
        </div>
    );
}

function turnBlock(turn: SpeakerTurn): TranscriptBlock {
    return {
        time: formatStamp(turn.start),
        speaker: turn.speaker,
        text: turn.segments.map((segment) => segment.text).join(" "),
    };
}

/**
 * A turn's words, each carrying its start time and place. Plain spans
 * rather than buttons: a long meeting has tens of thousands of words.
 * `first` is the index of the turn's first segment.
 */
function TimedWords({ turn, first }: { turn: SpeakerTurn; first: number }) {
    const pieces = turn.segments.flatMap((segment, offset) =>
        (segment.words?.length
            ? segment.words.map(({ word, start }) => ({ text: word, start }))
            : [{ text: segment.text, start: segment.start }]
        ).map((piece, word) => ({
            ...piece,
            segment: first + offset,
            word,
        })),
    );
    return pieces.map((piece, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: words are never reordered within a render of the transcript
        <Fragment key={i}>
            {i > 0 ? " " : null}
            <span
                data-start={piece.start}
                data-segment={piece.segment}
                data-word={piece.word}
                data-speaker={turn.speaker}
                className="cursor-pointer rounded-sm hover:bg-accent hover:text-strong"
            >
                {piece.text}
            </span>
        </Fragment>
    ));
}

/**
 * A block's start time. Plays the recording from there when the reader
 * has a player; otherwise plain text.
 */
function TimestampButton({
    time,
    onPlayFrom,
}: {
    time: string;
    onPlayFrom?: (seconds: number) => void;
}) {
    if (!onPlayFrom) {
        return (
            <span className="block pt-1.5 text-small tabular-nums text-muted-foreground select-none">
                {time}
            </span>
        );
    }
    return (
        <button
            type="button"
            onClick={() => onPlayFrom(timestampSeconds(time))}
            aria-label={`Play from ${time}`}
            className={cn(
                "squircle relative -ml-1.5 mt-0.5 rounded-[var(--radius-small)] px-1.5 py-1 text-small tabular-nums text-muted-foreground outline-none transition-colors select-none hover:bg-accent hover:text-strong focus-visible:text-strong focus-visible:ring-[3px] focus-visible:ring-ring/50",
                touchTargetClass,
            )}
        >
            {time}
        </button>
    );
}
