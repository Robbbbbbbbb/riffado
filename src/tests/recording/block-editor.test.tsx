// @vitest-environment jsdom
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BlockEditor } from "@/components/recording/block-editor";

const fetchMock = vi.fn();
const onSaved = vi.fn();
const onClose = vi.fn();

function respond(text: string) {
    return new Response(
        JSON.stringify({
            segments: [{ speaker: "Jean", start: 0, end: 1, text }],
        }),
    );
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    onSaved.mockReset();
    onClose.mockReset();
    render(
        <BlockEditor
            recordingId="rec-1"
            block={{ start: 0, count: 1, speaker: "Jean", text: "Helo" }}
            onSaved={onSaved}
            onClose={onClose}
        />,
    );
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const type = (value: string) =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const pause = () => act(() => vi.advanceTimersByTimeAsync(1000));
const sent = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body);

describe("block editor autosave", () => {
    it("saves after typing stops, each time against the last saved text", async () => {
        fetchMock.mockResolvedValueOnce(respond("Hello"));
        type("Hello");
        expect(fetchMock).not.toHaveBeenCalled();
        await pause();

        fetchMock.mockResolvedValueOnce(respond("Hello there"));
        type("Hello there");
        await pause();

        expect(sent(0)).toMatchObject({ expected: "Helo", text: "Hello" });
        expect(sent(1)).toMatchObject({
            expected: "Hello",
            text: "Hello there",
        });
        expect(onSaved).toHaveBeenCalledTimes(2);
    });

    it("stays open and says why when a save fails", async () => {
        fetchMock.mockResolvedValue(
            new Response(
                JSON.stringify({
                    error: "Reload and try again.",
                    code: "INVALID_INPUT",
                }),
                {
                    status: 409,
                },
            ),
        );
        type("Hello");
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Done" }));
        });

        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByText("Reload and try again.")).toBeDefined();
    });

    it("sends nothing when nothing changed", async () => {
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Done" }));
        });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith(false);
    });
});
