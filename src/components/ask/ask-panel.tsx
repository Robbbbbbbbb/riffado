"use client";

import { X } from "lucide-react";
import { useRef } from "react";
import { AskChat } from "@/components/ask/ask-chat";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AskSource } from "@/types/ask";

/** What the panel is asking: the open recording, or all of them. */
export type AskScope = "recording" | "library";

const SCOPES = [
    { value: "recording", label: "This recording" },
    { value: "library", label: "All recordings" },
] as const;

/**
 * Ask, docked beside the recording it sits in, or over it when there
 * isn't room for both (the parent must be a size container).
 */
export function AskPanel({
    recordingId,
    scope,
    onScopeChange,
    onClose,
    onOpenSource,
}: {
    recordingId: string;
    scope: AskScope;
    onScopeChange: (scope: AskScope) => void;
    onClose: () => void;
    /** Shows a cited moment; `covering` when the panel hides the reader. */
    onOpenSource: (source: AskSource, covering: boolean) => boolean;
}) {
    const panel = useRef<HTMLElement>(null);
    const askedId = scope === "recording" ? recordingId : null;

    return (
        <aside
            ref={panel}
            aria-label="Ask"
            className="absolute inset-0 z-20 flex min-h-0 flex-col bg-background @min-[40rem]:static @min-[40rem]:w-80 @min-[40rem]:shrink-0 @min-[40rem]:border-l @min-[40rem]:border-border @4xl:w-96"
        >
            <div className="flex shrink-0 items-center gap-1 border-b border-hairline px-3 py-2">
                {SCOPES.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={scope === option.value}
                        onClick={() => onScopeChange(option.value)}
                        className={cn(
                            "rounded-full px-2.5 py-1 text-small font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                            scope === option.value
                                ? "bg-accent text-strong"
                                : "text-subtle hover:text-strong",
                        )}
                    >
                        {option.label}
                    </button>
                ))}
                <Button
                    variant="ghost"
                    size="icon-compact"
                    className="ml-auto"
                    aria-label="Close Ask"
                    onClick={onClose}
                >
                    <X className="size-4" />
                </Button>
            </div>
            <AskChat
                key={askedId ?? "all"}
                recordingId={askedId}
                onOpenSource={(source) =>
                    onOpenSource(
                        source,
                        panel.current !== null &&
                            getComputedStyle(panel.current).position ===
                                "absolute",
                    )
                }
            />
        </aside>
    );
}
