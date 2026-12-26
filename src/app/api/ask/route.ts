import { NextResponse } from "next/server";
import { z } from "zod";
import { ask } from "@/lib/ask/ask";
import { AppError, apiHandler, ErrorCode } from "@/lib/errors";
import { consumeRateLimitBucket } from "@/lib/rate-limit";
import { requireEditor } from "@/lib/transcription/require-editor";

const HOURLY_QUESTIONS = 120;

const askSchema = z.object({
    messages: z
        .array(
            z.object({
                role: z.enum(["user", "assistant"]),
                content: z.string().min(1).max(20_000),
            }),
        )
        .min(1)
        .max(60)
        .refine((messages) => messages.at(-1)?.role === "user"),
    recordingId: z.string().max(100).optional(),
    timeZone: z.string().max(100).optional(),
});

/** Answer a question about the user's recordings. */
export const POST = apiHandler(async (request: Request) => {
    const userId = await requireEditor(request);

    const body = askSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
        throw new AppError(
            ErrorCode.INVALID_INPUT,
            "Send a question of up to 20,000 characters",
            400,
        );
    }
    const limit = await consumeRateLimitBucket(`ask:user:${userId}`, {
        limit: HOURLY_QUESTIONS,
        windowMs: 60 * 60 * 1000,
    });
    if (!limit.allowed) {
        throw new AppError(
            ErrorCode.RATE_LIMITED,
            "Too many questions in the last hour. Try again later.",
            429,
        );
    }

    const { messages, ...options } = body.data;
    return NextResponse.json(await ask(userId, messages, options));
});
