import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({
    provider: "Custom",
    baseUrl: "http://10.0.0.5:8000/v1",
    apiKey: "encrypted",
}));

vi.mock("@/db", () => ({
    db: {
        select: () => ({
            from: () => ({ where: () => ({ limit: async () => [saved] }) }),
        }),
    },
}));
vi.mock("@/lib/auth-server", () => ({
    requireApiSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/lib/encryption", () => ({ decrypt: () => "saved-key" }));
vi.mock("@/lib/env", () => ({ env: { IS_HOSTED: false } }));

import { POST } from "@/app/api/settings/ai/providers/models/route";

const fetchMock = vi.fn();

beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () =>
        Response.json({ data: [{ id: "b" }, { id: "a" }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const list = async (body: object) => {
    const response = await POST(
        new Request("http://localhost/api/settings/ai/providers/models", {
            method: "POST",
            body: JSON.stringify(body),
        }),
        { params: Promise.resolve({}) },
    );
    return response.json();
};
const authorization = () => fetchMock.mock.calls[0][1].headers.Authorization;

describe("listing a provider's models", () => {
    it("lists them and needs no key for your own server", async () => {
        const result = await list({
            provider: "Custom",
            baseUrl: "http://10.0.0.5:8000/v1/",
        });

        expect(fetchMock.mock.calls[0][0]).toBe(
            "http://10.0.0.5:8000/v1/models",
        );
        expect(authorization()).toBeUndefined();
        expect(result.models.map((m: { id: string }) => m.id)).toEqual([
            "a",
            "b",
        ]);
    });

    it("uses the saved key for the saved address", async () => {
        await list({
            provider: "Custom",
            baseUrl: saved.baseUrl,
            providerId: "cred-1",
        });

        expect(authorization()).toBe("Bearer saved-key");
    });

    it("never sends the saved key to another address", async () => {
        await list({
            provider: "Custom",
            baseUrl: "http://elsewhere.example/v1",
            providerId: "cred-1",
        });

        expect(authorization()).toBeUndefined();
    });
});
