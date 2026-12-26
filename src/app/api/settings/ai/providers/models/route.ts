/**
 * POST /api/settings/ai/providers/models
 *
 * Asks a provider which models it serves, so the Add/Edit dialogs can offer
 * a list instead of a model id the user has to look up.
 *
 * Request body: `{ provider, apiKey?, baseUrl?, providerId? }`. Nothing is
 * persisted. Without `apiKey`, `providerId` lends the saved key, but only
 * for the address it was saved with.
 *
 * OpenRouter is narrowed to models that take audio. Gemini and ElevenLabs
 * have no OpenAI-style catalog and return an empty list.
 */

import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { apiCredentials } from "@/db/schema";
import { findPreset, getTranscriptionStyle } from "@/lib/ai/provider-presets";
import { validateAiBaseUrl } from "@/lib/ai/validate-base-url";
import { requireApiSession } from "@/lib/auth-server";
import { decrypt } from "@/lib/encryption";
import { env } from "@/lib/env";
import { AppError, apiHandler, ErrorCode } from "@/lib/errors";
import type { ModelCapabilities } from "@/lib/transcription/capabilities";

interface ModelOption {
    id: string;
    name: string;
    capabilities?: ModelCapabilities;
}

interface CatalogModel {
    id?: unknown;
    name?: unknown;
    capabilities?: unknown;
    architecture?: {
        input_modalities?: string[];
    };
}

const UPSTREAM_TIMEOUT_MS = 10_000;
const MAX_MODELS = 500;

const addressOf = (provider: string, baseUrl: string | null) =>
    (
        baseUrl ||
        findPreset(provider)?.baseUrl ||
        "https://api.openai.com/v1"
    ).replace(/\/+$/, "");

export const POST = apiHandler(async (request: Request) => {
    // Gated behind a session so anonymous traffic can't burn our egress.
    const session = await requireApiSession(request);

    const body = (await request.json().catch(() => null)) as {
        provider?: unknown;
        apiKey?: unknown;
        baseUrl?: unknown;
        providerId?: unknown;
    } | null;

    const provider = typeof body?.provider === "string" ? body.provider : "";
    let apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    const baseUrl =
        typeof body?.baseUrl === "string" ? body.baseUrl.trim() : "";
    const providerId =
        typeof body?.providerId === "string" ? body.providerId : "";

    if (!provider) {
        throw new AppError(
            ErrorCode.MISSING_REQUIRED_FIELD,
            "provider is required",
            400,
        );
    }

    // Same hosted-mode loopback guard the credential routes apply, so the
    // hosted app process can't be tricked into probing internal endpoints.
    const urlCheck = validateAiBaseUrl(baseUrl, { isHosted: env.IS_HOSTED });
    if (!urlCheck.ok) {
        throw new AppError(ErrorCode.INVALID_INPUT, urlCheck.message, 400, {
            field: "baseUrl",
        });
    }

    const style = getTranscriptionStyle(provider);
    if (style === "gemini" || style === "elevenlabs") {
        return NextResponse.json({ models: [] satisfies ModelOption[] });
    }

    const address = addressOf(provider, baseUrl);

    if (!apiKey && providerId) {
        const [saved] = await db
            .select()
            .from(apiCredentials)
            .where(
                and(
                    eq(apiCredentials.id, providerId),
                    eq(apiCredentials.userId, session.user.id),
                ),
            )
            .limit(1);
        if (saved && addressOf(saved.provider, saved.baseUrl) === address) {
            apiKey = decrypt(saved.apiKey);
        }
    }

    const models = await fetchModels(
        address,
        apiKey,
        provider === "OpenRouter",
    );
    return NextResponse.json({ models });
});

function upstreamError(message: string, status: number): AppError {
    return new AppError(ErrorCode.AI_PROVIDER_API_ERROR, message, status);
}

/** The speech flags a server may add; other shapes are ignored. */
function readCapabilities(value: unknown): ModelCapabilities | undefined {
    const flags = value as Record<string, unknown> | null | undefined;
    if (
        typeof flags?.diarization !== "boolean" &&
        typeof flags?.word_timestamps !== "boolean"
    ) {
        return undefined;
    }
    return {
        diarization: flags.diarization === true,
        word_timestamps: flags.word_timestamps === true,
        num_speakers: flags.num_speakers === true,
    };
}

async function fetchModels(
    baseUrl: string,
    apiKey: string,
    audioOnly: boolean,
): Promise<ModelOption[]> {
    let response: Response;
    try {
        response = await fetch(`${baseUrl}/models`, {
            headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
            // A redirect could lead somewhere the address check never saw.
            redirect: "error",
            // Catalogs change; Next.js would otherwise serve a stale one.
            cache: "no-store",
        });
    } catch (err) {
        if ((err as Error).name === "TimeoutError") {
            throw upstreamError("Timed out listing models.", 504);
        }
        throw upstreamError("Couldn't reach that address.", 502);
    }

    if (response.status === 401 || response.status === 403) {
        // 400, not 401: our own session is fine.
        throw upstreamError("The service rejected the API key.", 400);
    }
    if (!response.ok) {
        throw upstreamError(
            `The service returned ${response.status} while listing models.`,
            502,
        );
    }

    const payload = (await response.json().catch(() => null)) as {
        data?: CatalogModel[];
    } | null;
    const list = Array.isArray(payload?.data) ? payload.data : [];

    const models = new Map<string, ModelOption>();
    for (const model of list) {
        if (typeof model?.id !== "string" || !model.id) continue;
        if (
            audioOnly &&
            !model.architecture?.input_modalities?.includes("audio")
        ) {
            continue;
        }
        const capabilities = readCapabilities(model.capabilities);
        models.set(model.id, {
            id: model.id,
            ...(capabilities ? { capabilities } : {}),
            name:
                typeof model.name === "string" && model.name
                    ? model.name
                    : model.id,
        });
    }
    return [...models.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, MAX_MODELS);
}
