import type {
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "openai/resources/chat/completions";
import { buildChatCompletionParams } from "@/lib/ai/chat-completion-params";
import { getEnhancementClient } from "@/lib/ai/enhancement-client";
import { numberCitations } from "@/lib/ask/citations";
import { askSystemPrompt } from "@/lib/ask/prompt";
import { AppError, ErrorCode } from "@/lib/errors";
import { type LibraryRecording, loadLibrary } from "@/lib/library/library";
import { LIBRARY_TOOLS, runLibraryTool } from "@/lib/library/tools";
import type { AskMessage, AskReply } from "@/types/ask";

const MAX_TOOL_ROUNDS = 6;
const MAX_ANSWER_TOKENS = 3000;
const SCOPED_TRANSCRIPT_CHARS = 100_000;

const tools: ChatCompletionTool[] = LIBRARY_TOOLS.map((tool) => ({
    type: "function",
    function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
    },
}));

/** `YYYY-MM-DD` in the reader's time zone, falling back to UTC. */
function calendar(timeZone: string | undefined): (date: Date) => string {
    const format = (zone: string) =>
        new Intl.DateTimeFormat("en-CA", {
            timeZone: zone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
    let formatter: Intl.DateTimeFormat;
    try {
        formatter = format(timeZone || "UTC");
    } catch {
        formatter = format("UTC");
    }
    return (date) => formatter.format(date);
}

const rejectsTools = (error: unknown) => {
    const { status, message } = (error ?? {}) as {
        status?: number;
        message?: string;
    };
    return status === 400 && /tool|function/i.test(message ?? "");
};

function parseArguments(json: string): Record<string, unknown> {
    try {
        const value = JSON.parse(json || "{}");
        return value && typeof value === "object" ? value : {};
    } catch {
        return {};
    }
}

/**
 * Answer the last message of a conversation from the user's recordings,
 * with their text model. `recordingId` narrows it to one recording.
 */
export async function ask(
    userId: string,
    messages: AskMessage[],
    options: { recordingId?: string; timeZone?: string } = {},
): Promise<AskReply> {
    const { openai, model } = await getEnhancementClient(userId);
    let library = await loadLibrary(userId);
    let scoped: LibraryRecording | undefined;
    if (options.recordingId) {
        scoped = library.find((r) => r.id === options.recordingId);
        if (!scoped) {
            throw new AppError(
                ErrorCode.RECORDING_NOT_FOUND,
                "Recording not found",
                404,
            );
        }
        library = [scoped];
    }
    const dayOf = calendar(options.timeZone);
    const run = (name: string, args: Record<string, unknown>) =>
        JSON.stringify(runLibraryTool(library, name, args, dayOf));

    const system = [askSystemPrompt(dayOf(new Date()), scoped?.title ?? null)];
    if (scoped) {
        system.push(
            `ref: ${scoped.id}\nDate: ${dayOf(scoped.date)}\nSummary: ${scoped.summary || "none"}\n\nTranscript:\n${scoped.transcript.slice(0, SCOPED_TRANSCRIPT_CHARS) || "(not transcribed)"}`,
        );
    }
    const conversation: ChatCompletionMessageParam[] = [
        { role: "system", content: system.join("\n\n") },
        ...messages,
    ];

    const complete = async (withTools: boolean) => {
        try {
            return await openai.chat.completions.create({
                ...buildChatCompletionParams({
                    model,
                    messages: conversation,
                    temperature: 0.2,
                    maxTokens: MAX_ANSWER_TOKENS,
                }),
                ...(withTools ? { tools } : {}),
            });
        } catch (error) {
            if (withTools && rejectsTools(error)) throw error;
            console.error("Ask: the text model request failed:", error);
            throw new AppError(
                ErrorCode.AI_PROVIDER_API_ERROR,
                "Your text AI provider didn't answer. Check that it's running and try again.",
                502,
            );
        }
    };

    let useTools = true;
    for (let round = 0; ; round++) {
        let response: Awaited<ReturnType<typeof complete>>;
        try {
            response = await complete(useTools && round < MAX_TOOL_ROUNDS);
        } catch (error) {
            if (!useTools || round > 0 || !rejectsTools(error)) throw error;
            // This model can't call tools, so look things up for it.
            useTools = false;
            const question = messages.at(-1)?.content ?? "";
            conversation.splice(1, 0, {
                role: "system",
                content: `You have no tools. These are the search results and latest recordings for the question:\n${run("search_transcripts", { query: question, limit: 15 })}\n${run("list_recordings", { limit: 10 })}`,
            });
            response = await complete(false);
        }

        const reply = response.choices[0]?.message;
        const calls = (reply?.tool_calls ?? []).filter(
            (call) => call.type === "function",
        );
        if (calls.length === 0) {
            if (!reply?.content?.trim()) {
                throw new AppError(
                    ErrorCode.AI_PROVIDER_API_ERROR,
                    "The model gave no answer. Try again or use another model.",
                    502,
                );
            }
            return numberCitations(reply.content, library);
        }
        conversation.push({
            role: "assistant",
            content: reply?.content ?? null,
            tool_calls: calls,
        });
        for (const call of calls) {
            conversation.push({
                role: "tool",
                tool_call_id: call.id,
                content: run(
                    call.function.name,
                    parseArguments(call.function.arguments),
                ),
            });
        }
    }
}
