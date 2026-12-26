// @vitest-environment jsdom
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockEditor } from "@/components/recording/block-editor";
import { WordMoveMenu } from "@/components/recording/word-move-menu";

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.getSelection()?.removeAllRanges();
});

const block = { start: 0, count: 1, speaker: "Speaker 1", text: "no?" };

describe("leaving the block editor", () => {
    const open = () => {
        const onClose = vi.fn();
        render(
            <>
                <p>elsewhere</p>
                <BlockEditor
                    recordingId="r1"
                    block={block}
                    onSaved={vi.fn()}
                    onClose={onClose}
                />
            </>,
        );
        return onClose;
    };

    it("closes on Escape, wherever focus is", async () => {
        const onClose = open();
        await act(async () => {
            fireEvent.keyDown(document.body, { key: "Escape" });
        });
        expect(onClose).toHaveBeenCalledWith(false);
    });

    it("closes on a click elsewhere, not inside", async () => {
        const onClose = open();
        const box = screen.getByRole("textbox");
        await act(async () => {
            fireEvent.pointerDown(box);
            fireEvent.click(box);
        });
        expect(onClose).not.toHaveBeenCalled();
        await act(async () => {
            fireEvent.pointerDown(screen.getByText("elsewhere"));
            fireEvent.click(screen.getByText("elsewhere"));
        });
        expect(onClose).toHaveBeenCalledWith(false);
    });
});

describe("moving selected words", () => {
    it("offers the other speaker and reports the words picked", async () => {
        vi.useFakeTimers();
        const container = createRef<HTMLDivElement>();
        const onMove = vi.fn();
        render(
            <>
                <div ref={container}>
                    {["bathroom?", "Um,"].map((word, i) => (
                        <span
                            key={word}
                            data-segment="0"
                            data-word={i}
                            data-speaker="Speaker 2"
                        >
                            {word}
                        </span>
                    ))}
                </div>
                <WordMoveMenu
                    container={container}
                    speakers={["Speaker 1", "Speaker 2"]}
                    onMove={onMove}
                />
            </>,
        );
        const range = document.createRange();
        range.selectNodeContents(screen.getByText("Um,"));
        await act(async () => {
            window.getSelection()?.addRange(range);
            document.dispatchEvent(new Event("selectionchange"));
            await vi.advanceTimersByTimeAsync(200);
        });
        expect(screen.queryByRole("button", { name: "Speaker 2" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Speaker 1" }));
        expect(onMove).toHaveBeenCalledWith({
            action: "move",
            from: { segment: 0, word: 1 },
            to: { segment: 0, word: 1 },
            expected: "Um,",
            name: "Speaker 1",
        });
    });
});
