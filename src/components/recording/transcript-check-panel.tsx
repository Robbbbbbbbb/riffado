"use client";

import { Button } from "@/components/ui/button";
import { formatStamp } from "@/lib/format-duration";
import type { TranscriptFix } from "@/types/transcription";

/** State of the transcript check, owned by the reader. */
export interface TranscriptCheck {
    running: boolean;
    /** What the last check changed, or null before one finishes. */
    changes: TranscriptFix[] | null;
    onRun: () => void;
    onDismiss: () => void;
}

export function TranscriptCheckPanel({
    running,
    changes,
    disabled,
    onRun,
    onDismiss,
}: TranscriptCheck & { disabled: boolean }) {
    return (
        <div className="flex flex-col items-start gap-2">
            <Button
                variant="outline"
                size="compact"
                disabled={disabled || running}
                onClick={onRun}
            >
                {running ? "Checking…" : "Check transcript"}
            </Button>
            {changes ? (
                <output className="flex flex-col items-start gap-1 text-small text-muted-foreground">
                    <span className="font-semibold text-strong">
                        {changes.length === 0
                            ? "No changes suggested"
                            : `${changes.length} ${changes.length === 1 ? "change" : "changes"} made. Check them against the audio.`}
                    </span>
                    {changes.map((fix) => (
                        <span key={`${fix.kind}-${fix.time}-${fix.to}`}>
                            {formatStamp(fix.time)}{" "}
                            {fix.kind === "speaker"
                                ? `“${fix.text}” moved from ${fix.from} to ${fix.to}`
                                : `“${fix.from}” changed to “${fix.to}”`}
                        </span>
                    ))}
                    <Button
                        variant="link"
                        size="compact"
                        className="px-0 text-muted-foreground underline hover:text-strong"
                        onClick={onDismiss}
                    >
                        Dismiss
                    </Button>
                </output>
            ) : null}
        </div>
    );
}
