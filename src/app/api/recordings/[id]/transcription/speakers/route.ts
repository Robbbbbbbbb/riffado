import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth-server";
import { isHostedLockedOut } from "@/lib/entitlements";
import { AppError, apiHandler, ErrorCode } from "@/lib/errors";
import { saveSpeakerEdit } from "@/lib/transcription/speaker-edits";

type IdContext = { params: Promise<{ id: string }> };

const speaker = z.string().min(1).max(100);
// No line breaks: the name becomes part of a one-line transcript header.
const name = z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[^\r\n]+$/);

const editSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("rename"), speaker, name }),
    z.object({
        action: z.literal("reassign"),
        start: z.number().int().min(0),
        count: z.number().int().min(1),
        speaker,
        name,
    }),
]);

/** Rename a speaker, or move a block of the transcript to another one. */
export const POST = apiHandler<IdContext>(async (request, context) => {
    const session = await requireApiSession(request);
    const { id } = await (context as IdContext).params;

    if (await isHostedLockedOut(session.user.id)) {
        throw new AppError(
            ErrorCode.ACCOUNT_LOCKED,
            "Your hosted plan has lapsed. Subscribe to resume editing, or export your data.",
            403,
        );
    }

    const edit = editSchema.safeParse(await request.json().catch(() => null));
    if (!edit.success) {
        throw new AppError(
            ErrorCode.INVALID_INPUT,
            "Speaker names must be 1 to 60 characters on one line",
            400,
        );
    }

    await saveSpeakerEdit(session.user.id, id, edit.data);
    return NextResponse.json({ success: true });
});
