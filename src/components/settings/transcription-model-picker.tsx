"use client";

/**
 * Model picker shared by the Add/Edit provider dialogs.
 *
 * It asks the provider which models it serves (debounced on the address and
 * key) and lists them. When that gives nothing, it falls back to the preset's
 * `knownTranscriptionModels`, then to a freeform input. Lists always end with
 * "Type a model name".
 */

import { useEffect, useId, useRef, useState } from "react";
import {
    dialogInputClass,
    monoInputClass,
} from "@/components/settings/form-controls";
import { SettingsSelectTrigger } from "@/components/settings/settings-select";
import { Field, FieldInput } from "@/components/ui/field";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectValue,
} from "@/components/ui/select";
import { isLocalPreset, type ProviderPreset } from "@/lib/ai/provider-presets";
import { getApiErrorMessage } from "@/lib/api-errors";
import {
    type ModelCapabilities,
    transcriptionSupport,
} from "@/lib/transcription/capabilities";
import { cn } from "@/lib/utils";

interface ModelOption {
    id: string;
    name: string;
    capabilities?: ModelCapabilities;
}

const CUSTOM_SENTINEL = "__custom__";

interface Props {
    preset: ProviderPreset | undefined;
    /** A saved provider whose hidden key can be used to list models. */
    providerId?: string;
    apiKey: string;
    baseUrl: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    /** Set when the model will transcribe, to say what it can't do. */
    transcribes?: boolean;
    /** An error from saving that belongs to the model. */
    error?: string | null;
}

export function TranscriptionModelPicker({
    preset,
    providerId,
    apiKey,
    baseUrl,
    value,
    onChange,
    disabled,
    error,
    transcribes,
}: Props) {
    const fieldId = useId();
    const [served, setServed] = useState<ModelOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [listError, setListError] = useState<string | null>(null);
    // Discards out-of-order replies when the user edits the form faster
    // than the network responds.
    const requestId = useRef(0);
    const current = useRef({ value, onChange });
    current.current = { value, onChange };

    const providerName = preset?.name ?? "";
    const style = preset?.transcriptionStyle;
    const audioOnly = preset?.fetchAudioModels === true;
    const hasKey = apiKey.trim().length > 0 || providerId !== undefined;
    // A server of your own may not check keys; a cloud service does.
    const ownServer = isLocalPreset(providerName) || providerName === "Custom";
    const shouldFetch =
        style !== "gemini" &&
        style !== "elevenlabs" &&
        (ownServer ? baseUrl.trim().length > 0 : hasKey);

    useEffect(() => {
        const reqId = ++requestId.current;
        setServed([]);
        setListError(null);
        setLoading(shouldFetch);
        if (!shouldFetch) return;
        const timer = setTimeout(async () => {
            try {
                const res = await fetch("/api/settings/ai/providers/models", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        provider: providerName,
                        apiKey,
                        baseUrl: baseUrl || null,
                        providerId,
                    }),
                });
                if (reqId !== requestId.current) return;
                if (!res.ok) {
                    const message = await getApiErrorMessage(
                        res,
                        "Couldn't load the models",
                    );
                    if (reqId === requestId.current) setListError(message);
                    return;
                }
                const data = (await res.json().catch(() => null)) as {
                    models?: ModelOption[];
                } | null;
                if (reqId !== requestId.current) return;
                const models = data?.models ?? [];
                setServed(models);
                if (models.length === 1 && !current.current.value) {
                    current.current.onChange(models[0].id);
                }
            } catch {
                if (reqId !== requestId.current) return;
                setListError("Couldn't load the models");
            } finally {
                if (reqId === requestId.current) setLoading(false);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [shouldFetch, providerName, apiKey, baseUrl, providerId]);

    const known = preset?.knownTranscriptionModels ?? [];
    // Known transcription models first, then the rest as sent.
    const rank = (model: ModelOption) => (known.includes(model.id) ? 0 : 1);
    const options: ModelOption[] = served.length
        ? [...served].sort((a, b) => rank(a) - rank(b))
        : audioOnly
          ? []
          : known.map((id) => ({ id, name: id }));

    const hasOptions = options.length > 0;

    // Custom-mode toggle: true when the user explicitly picked "Type a
    // model name" OR when the stored `value` isn't one of the curated
    // options (legacy values or hand-typed ids from a stale release).
    const [useCustom, setUseCustom] = useState(false);

    // Reset whenever the selected preset changes. Without this, picking
    // "Type a model name" on one provider and then switching providers
    // leaves the picker stuck in freeform mode for the new provider.
    // biome-ignore lint/correctness/useExhaustiveDependencies: intentional — reset on preset change only.
    useEffect(() => {
        setUseCustom(false);
    }, [providerName]);

    useEffect(() => {
        if (!hasOptions) {
            setUseCustom(false);
            return;
        }
        if (value && !options.some((o) => o.id === value)) {
            setUseCustom(true);
        }
        // We deliberately don't flip useCustom back to false when value
        // matches an option — the user might be in the middle of typing.
    }, [hasOptions, options, value]);

    const handleSelectChange = (selected: string) => {
        if (selected === CUSTOM_SENTINEL) {
            setUseCustom(true);
            onChange("");
            return;
        }
        setUseCustom(false);
        onChange(selected);
    };

    let hint: string | undefined;
    if (loading) {
        hint = "Looking for models…";
    } else if (audioOnly) {
        hint = served.length
            ? "Only models that take audio are listed. They transcribe mp3 and wav recordings"
            : "Paste your key to see the models that take audio";
    } else if (listError) {
        hint = `${listError.replace(/\.$/, "")}. You can type the model name`;
    } else if (served.length) {
        hint = `${served.length} ${served.length === 1 ? "model" : "models"} found on this service`;
    }

    // Elsewhere a failed lookup only means typing the name, so it's a hint.
    const fieldError = error || (audioOnly ? listError : null) || undefined;

    // A server with one model uses it whatever name it is sent.
    const declared = (
        served.find((m) => m.id === value) ??
        (served.length === 1 ? served[0] : undefined)
    )?.capabilities;
    const support =
        transcribes && preset && value && !loading
            ? transcriptionSupport(preset, value, declared)
            : null;

    const field = (
        <Field label="Model" id={fieldId} error={fieldError} hint={hint}>
            {hasOptions && !useCustom ? (
                <Select
                    value={value || undefined}
                    onValueChange={handleSelectChange}
                    disabled={disabled}
                >
                    <SettingsSelectTrigger
                        id={fieldId}
                        aria-describedby={
                            fieldError || hint
                                ? `${fieldId}-message`
                                : undefined
                        }
                        aria-invalid={fieldError ? true : undefined}
                        className="h-10 w-full rounded-[var(--radius-inner)] border-input font-mono text-small font-normal data-[size=default]:h-10"
                    >
                        <SelectValue placeholder="Pick a model" />
                    </SettingsSelectTrigger>
                    <SelectContent>
                        {options.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                                {m.name}
                            </SelectItem>
                        ))}
                        <SelectItem value={CUSTOM_SENTINEL}>
                            Type a model name…
                        </SelectItem>
                    </SelectContent>
                </Select>
            ) : (
                <div className="flex flex-col gap-1.5">
                    <FieldInput
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={
                            preset?.defaultModel ||
                            "whisper-large-v3, qwen2.5:14b"
                        }
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        disabled={disabled}
                        className={`${dialogInputClass} ${monoInputClass}`}
                    />
                    {hasOptions && (
                        <button
                            type="button"
                            className="w-fit text-small text-subtle underline-offset-2 outline-none hover:text-strong hover:underline focus-visible:underline"
                            onClick={() => {
                                setUseCustom(false);
                                onChange(options[0]?.id ?? "");
                            }}
                        >
                            Pick from the list instead
                        </button>
                    )}
                </div>
            )}
        </Field>
    );

    return (
        <div className="flex flex-col gap-2">
            {field}
            {support ? (
                <output
                    className={cn(
                        "flex flex-col gap-1 text-small",
                        support.status === "partial"
                            ? "text-strong"
                            : "text-muted-foreground",
                    )}
                >
                    {support.notes.map((note) => (
                        <span key={note}>{note}</span>
                    ))}
                </output>
            ) : null}
        </div>
    );
}
