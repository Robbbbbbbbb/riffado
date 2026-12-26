import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth-server";
import { isHostedLockedOut } from "@/lib/entitlements";
import { AppError, apiHandler, ErrorCode } from "@/lib/errors";
import {
    revertTranscriptEdits,
    saveTranscriptEdit,
} from "@/lib/transcription/transcript-edits";

type IdContext = { params: Promise<{ id: string }> };

const speaker = z.string().min(1).max(100);
// No line breaks: the name becomes part of a one-line transcript header.
const name = z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[^\r\n]+$/);
const start = z.number().int().min(0);
const count = z.number().int().min(1);
const blockText = z.string().max(100_000);

const editSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("rename"), speaker, name }),
    z.object({
        action: z.literal("reassign"),
        start,
        count,
        speaker,
        name,
    }),
    z.object({
        action: z.literal("text"),
        start,
        count,
        speaker,
        expected: blockText,
        text: blockText.trim().min(1),
    }),
]);

async function requireEditor(request: Request): Promise<string> {
    const session = await requireApiSession(request);
    if (await isHostedLockedOut(session.user.id)) {
        throw new AppError(
            ErrorCode.ACCOUNT_LOCKED,
            "Your hosted plan has lapsed. Subscribe to resume editing, or export your data.",
            403,
        );
    }
    return session.user.id;
}

/** Edit a block's text, rename a speaker, or move a block to another one. */
export const POST = apiHandler<IdContext>(async (request, context) => {
    const userId = await requireEditor(request);
    const { id } = await (context as IdContext).params;

    const edit = editSchema.safeParse(await request.json().catch(() => null));
    if (!edit.success) {
        throw new AppError(
            ErrorCode.INVALID_INPUT,
            "Blocks can't be empty, and speaker names must be 1 to 60 characters",
            400,
        );
    }

    const segments = await saveTranscriptEdit(userId, id, edit.data);
    return NextResponse.json({ segments });
});

/** Discard every edit and go back to the original transcript. */
export const DELETE = apiHandler<IdContext>(async (request, context) => {
    const userId = await requireEditor(request);
    const { id } = await (context as IdContext).params;

    await revertTranscriptEdits(userId, id);
    return NextResponse.json({ success: true });
});
