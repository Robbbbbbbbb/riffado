import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/errors";
import { requireEditor } from "@/lib/transcription/require-editor";
import { checkTranscript } from "@/lib/transcription/transcript-check";

type IdContext = { params: Promise<{ id: string }> };

/** Have the user's text model correct the edited copy. */
export const POST = apiHandler<IdContext>(async (request, context) => {
    const userId = await requireEditor(request);
    const { id } = await (context as IdContext).params;

    return NextResponse.json(await checkTranscript(userId, id));
});
