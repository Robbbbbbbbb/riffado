"use client";

import { type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { voiceColor } from "@/lib/transcription/segments-view";
import type { TranscriptEdit, WordPosition } from "@/types/transcription";

const SETTLE_MS = 120;

type Move = Extract<TranscriptEdit, { action: "move" }>;

interface Picked {
    from: WordPosition;
    to: WordPosition;
    expected: string;
    /** Set when every picked word has the same speaker. */
    speaker: string | null;
    x: number;
    y: number;
}

/** The words the current text selection covers inside `container`. */
function readSelection(container: HTMLElement): Picked | null {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return null;
    }
    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return null;

    const words = [
        ...container.querySelectorAll<HTMLElement>("[data-segment]"),
    ].filter((word) => {
        const own = document.createRange();
        own.selectNodeContents(word);
        // Touching an edge isn't selecting the word.
        return (
            range.compareBoundaryPoints(Range.END_TO_START, own) < 0 &&
            range.compareBoundaryPoints(Range.START_TO_END, own) > 0
        );
    });
    const first = words[0];
    const last = words.at(-1);
    if (!first || !last) return null;

    const position = (word: HTMLElement) => ({
        segment: Number(word.dataset.segment),
        word: Number(word.dataset.word),
    });
    const speakers = new Set(words.map((word) => word.dataset.speaker));
    const box = range.getBoundingClientRect?.();
    return {
        from: position(first),
        to: position(last),
        expected: words.map((word) => word.textContent).join(" "),
        speaker: speakers.size === 1 ? (first.dataset.speaker ?? null) : null,
        x: box ? box.left + box.width / 2 : 0,
        y: box ? box.top : 0,
    };
}

/**
 * Floats over selected transcript words and gives them to another speaker
 * in one click.
 */
export function WordMoveMenu({
    container,
    speakers,
    onMove,
}: {
    container: RefObject<HTMLElement | null>;
    speakers: string[];
    onMove: (move: Move) => void;
}) {
    const [picked, setPicked] = useState<Picked | null>(null);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const read = () => {
            setPicked(
                container.current ? readSelection(container.current) : null,
            );
        };
        const later = () => {
            clearTimeout(timer);
            timer = setTimeout(read, SETTLE_MS);
        };
        document.addEventListener("selectionchange", later);
        window.addEventListener("scroll", later, true);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("selectionchange", later);
            window.removeEventListener("scroll", later, true);
        };
    }, [container]);

    if (!picked) return null;

    let next = 1;
    while (speakers.includes(`Speaker ${next}`)) next += 1;
    const choices = speakers.filter((name) => name !== picked.speaker);
    const move = (name: string) => {
        const { from, to, expected } = picked;
        window.getSelection()?.removeAllRanges();
        setPicked(null);
        onMove({ action: "move", from, to, expected, name });
    };
    const button =
        "rounded-full px-2.5 py-1 text-small font-semibold text-strong outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50";

    return createPortal(
        <div
            role="toolbar"
            aria-label="Move selected words"
            className="fixed z-50 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center gap-1 rounded-full border border-border bg-popover p-1 shadow-lg"
            style={{
                left: picked.x,
                top: picked.y > 56 ? picked.y - 46 : picked.y + 30,
            }}
            // Pressing a button must not drop the selection.
            onPointerDown={(event) => event.preventDefault()}
        >
            <span className="px-2 text-small text-muted-foreground select-none">
                Move to
            </span>
            {choices.map((name) => (
                <button
                    key={name}
                    type="button"
                    className={button}
                    style={{ color: voiceColor(name, speakers) }}
                    onClick={() => move(name)}
                >
                    {name}
                </button>
            ))}
            <button
                type="button"
                className={button}
                onClick={() => move(`Speaker ${next}`)}
            >
                New speaker
            </button>
        </div>,
        document.body,
    );
}
