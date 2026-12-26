"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getApiErrorMessage } from "@/lib/api-errors";
import { toast } from "@/lib/toast";
import type { TranscriptSegment } from "@/types/transcription";

const SAVE_DELAY_MS = 800;
// Browsers refuse keepalive bodies over 64 KiB.
const KEEPALIVE_LIMIT = 60_000;

/** The block being edited: its segments in the whole transcript. */
export interface EditedBlock {
    start: number;
    count: number;
    speaker: string;
    text: string;
}

interface Props {
    recordingId: string;
    block: EditedBlock;
    /** Called with every saved version of the whole transcript. */
    onSaved: (segments: TranscriptSegment[]) => void;
    /** Called once editing ends; `changed` when anything was saved. */
    onClose: (changed: boolean) => void;
}

/** A transcript block as a text box that saves itself as you type. */
export function BlockEditor({ recordingId, block, onSaved, onClose }: Props) {
    const [draft, setDraft] = useState(block.text);
    const [status, setStatus] = useState<string | null>(null);
    const draftRef = useRef(draft);
    draftRef.current = draft;
    const session = useRef({ ...block, recordingId, changed: false });
    const queue = useRef(Promise.resolve(true));
    const callbacks = useRef({ onSaved, onClose });
    callbacks.current = { onSaved, onClose };

    const textarea = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        const box = textarea.current;
        box?.focus();
        box?.setSelectionRange(box.value.length, box.value.length);
    }, []);

    // Saves run one at a time, each against the text the last one stored.
    const save = useCallback(() => {
        queue.current = queue.current.then(async () => {
            const current = session.current;
            const text = draftRef.current.trim().replace(/\s+/g, " ");
            if (text === current.text) return true;
            if (!text) {
                setStatus("A block can't be empty");
                return false;
            }
            setStatus("Saving…");
            try {
                const body = JSON.stringify({
                    action: "text",
                    start: current.start,
                    count: current.count,
                    speaker: current.speaker,
                    expected: current.text,
                    text,
                });
                const response = await fetch(
                    `/api/recordings/${current.recordingId}/transcription/edits`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body,
                        // Lets the last save outlive a closed tab.
                        keepalive: new Blob([body]).size < KEEPALIVE_LIMIT,
                    },
                );
                if (!response.ok) {
                    const message = await getApiErrorMessage(
                        response,
                        "Could not save",
                    );
                    setStatus(message);
                    return false;
                }
                const { segments } = (await response.json()) as {
                    segments: TranscriptSegment[];
                };
                // The block may now span fewer segments.
                const after = segments.slice(current.start);
                let count = 0;
                let saved = "";
                while (saved !== text && count < after.length) {
                    saved = `${saved} ${after[count].text}`.trim();
                    count += 1;
                }
                current.count = count;
                current.text = saved;
                current.changed = true;
                setStatus("Saved");
                callbacks.current.onSaved(segments);
                return true;
            } catch {
                setStatus("Could not save");
                return false;
            }
        });
        return queue.current;
    }, []);

    useEffect(() => {
        if (draft === session.current.text) return;
        const timer = setTimeout(save, SAVE_DELAY_MS);
        return () => clearTimeout(timer);
    }, [draft, save]);

    // Leaving any other way than Done still saves.
    const mounted = useRef(true);
    const closed = useRef(false);
    useEffect(() => {
        mounted.current = true;
        const flush = () => void save();
        window.addEventListener("pagehide", flush);
        return () => {
            window.removeEventListener("pagehide", flush);
            mounted.current = false;
            // A remount (Strict Mode) restores the flag before this runs.
            queueMicrotask(async () => {
                if (mounted.current || closed.current) return;
                if (!(await save())) {
                    toast.error("Your last transcript change was not saved");
                }
                callbacks.current.onClose(session.current.changed);
            });
        };
    }, [save]);

    const done = async () => {
        if (!(await save())) return;
        closed.current = true;
        callbacks.current.onClose(session.current.changed);
    };

    // Escape or a click anywhere else ends the edit. An emptied block
    // keeps what was last saved.
    const wrapper = useRef<HTMLDivElement>(null);
    const leave = useRef(done);
    leave.current = async () => {
        if (draftRef.current.trim()) return done();
        closed.current = true;
        callbacks.current.onClose(session.current.changed);
    };
    useEffect(() => {
        // A selection dragged out of the box ends outside it; that's not
        // a click elsewhere.
        let startedInside = false;
        const inside = (target: EventTarget | null) =>
            wrapper.current?.contains(target as Node) ?? false;
        const down = (event: PointerEvent) => {
            startedInside = inside(event.target);
        };
        const click = (event: MouseEvent) => {
            if (!startedInside && !inside(event.target)) void leave.current();
            startedInside = false;
        };
        const key = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !event.isComposing) {
                void leave.current();
            }
        };
        document.addEventListener("pointerdown", down, true);
        document.addEventListener("click", click, true);
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("pointerdown", down, true);
            document.removeEventListener("click", click, true);
            document.removeEventListener("keydown", key);
        };
    }, []);

    return (
        <div ref={wrapper} className="flex flex-col gap-2">
            <textarea
                ref={textarea}
                aria-label={`Text said by ${block.speaker}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="squircle field-sizing-content min-h-20 w-full resize-y rounded-[var(--radius-control)] border border-border bg-card p-3 text-transcript text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
            <div className="flex items-center gap-3">
                <Button variant="ink" size="compact" onClick={done}>
                    Done
                </Button>
                <output className="text-small text-muted-foreground">
                    {status ?? "Changes save as you type"}
                </output>
            </div>
        </div>
    );
}
