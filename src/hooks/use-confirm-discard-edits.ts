import { useCallback } from "react";
import { useConfirm } from "@/components/confirm-dialog";

/** Ask before a new transcription throws away speaker edits. */
export function useConfirmDiscardEdits(): () => Promise<boolean> {
    const confirm = useConfirm();
    return useCallback(
        () =>
            confirm({
                title: "Replace your edited transcript?",
                description:
                    "Transcribing again replaces the original and removes your speaker names and changes.",
                confirmLabel: "Transcribe again",
                onConfirm: () => {},
            }),
        [confirm],
    );
}
