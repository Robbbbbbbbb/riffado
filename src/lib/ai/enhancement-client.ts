import { eq } from "drizzle-orm";
import { OpenAI } from "openai";
import { db } from "@/db";
import { apiCredentials } from "@/db/schema";
import { supportsEnhancement } from "@/lib/ai/provider-presets";
import { decrypt } from "@/lib/encryption";
import { AppError, ErrorCode } from "@/lib/errors";

/**
 * The user's text-model client: their enhancement-default provider, or any
 * other that can chat. Throws when none is configured.
 */
export async function getEnhancementClient(userId: string) {
    const userCredentials = await db
        .select()
        .from(apiCredentials)
        .where(eq(apiCredentials.userId, userId))
        .orderBy(apiCredentials.createdAt);

    // Transcription-only providers are skipped in both picks: a stored
    // enhancement default can predate that restriction.
    const credentials =
        userCredentials.find(
            (row) =>
                row.isDefaultEnhancement && supportsEnhancement(row.provider),
        ) ?? userCredentials.find((row) => supportsEnhancement(row.provider));

    if (!credentials) {
        throw new AppError(
            ErrorCode.AI_PROVIDER_NOT_CONFIGURED,
            "No AI provider configured",
            400,
        );
    }

    const openai = new OpenAI({
        apiKey: decrypt(credentials.apiKey),
        baseURL: credentials.baseUrl || undefined,
    });

    // The configured default model can be a transcription-only id when the
    // user only set up a transcription provider.
    let model = credentials.defaultModel || "gpt-4o-mini";
    if (model.includes("whisper")) {
        const baseUrl = credentials.baseUrl || "";
        if (baseUrl.includes("groq")) {
            model = "llama-3.1-8b-instant";
        } else if (baseUrl.includes("together")) {
            model = "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo";
        } else if (baseUrl.includes("openrouter")) {
            model = "openai/gpt-4o-mini";
        } else {
            model = "gpt-4o-mini";
        }
    }

    return { openai, model, credentials };
}
