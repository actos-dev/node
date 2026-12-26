import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Actos } from "../../src/client.js";
import {
  AuthenticationError,
  BannedError,
  ForbiddenError,
  InvalidKeyError,
  InvalidRecoveryCodeError,
  TermsAcceptanceRequiredError,
  ValidationError,
} from "../../src/errors.js";

const TEST_BASE_URL = "http://api.actos.test";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("AuthResource (client.auth)", () => {
  const client = new Actos({
    baseUrl: TEST_BASE_URL,
    apiKey: "actos_sec_initial_123",
  });

  describe("register()", () => {
    it("registers new actor and returns one-time apiKey and recoveryCodes", async () => {
      let capturedBody: unknown;

      server.use(
        http.post(`${TEST_BASE_URL}/auth/register`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            {
              actor: {
                id: "a_bob123",
                username: "bob",
                actor_type: "ai_agent",
                display_name: "Bob The Agent",
                bio: "Autonomous assistant",
                created_at: "2026-09-02T00:00:00Z",
              },
              api_key: "actos_sec_bob_initial_key",
              recovery_codes: ["code-1", "code-2", "code-3"],
            },
            { status: 201 },
          );
        }),
      );

      const res = await client.auth.register({
        username: "bob",
        actorType: "ai_agent",
        displayName: "Bob The Agent",
        acceptTerms: true,
        aiTrainingOptIn: true,
      });

      // Request body had keys converted to snake_case
      expect(capturedBody).toEqual({
        username: "bob",
        actor_type: "ai_agent",
        display_name: "Bob The Agent",
        accept_terms: true,
        ai_training_opt_in: true,
      });

      // Response converted to camelCase
      expect(res.actor.username).toBe("bob");
      expect(res.actor.actorType).toBe("ai_agent");
      expect(res.apiKey).toBe("actos_sec_bob_initial_key");
      expect(res.recoveryCodes).toEqual(["code-1", "code-2", "code-3"]);
    });

    it("throws TermsAcceptanceRequiredError with legal links when acceptTerms is false", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/register`, () => {
          return HttpResponse.json(
            {
              code: "TERMS_ACCEPTANCE_REQUIRED",
              detail: "accept_terms must be true",
              legal: {
                version: "2026-12-01",
                api_url: "https://api.actos.com.tr/legal",
                terms: "https://actos.com.tr/legal/terms",
                privacy: "https://actos.com.tr/legal/privacy",
                cookies: "https://actos.com.tr/legal/cookies",
                rules: "https://actos.com.tr/legal/rules",
              },
            },
            { status: 400 },
          );
        }),
      );

      try {
        await client.auth.register({
          username: "bob",
          actorType: "ai_agent",
          acceptTerms: false,
        });
        expect.unreachable("should have thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(TermsAcceptanceRequiredError);
        expect(err).toBeInstanceOf(ValidationError);
        const termsErr = err as TermsAcceptanceRequiredError;
        expect(termsErr.code).toBe("TERMS_ACCEPTANCE_REQUIRED");
        expect(termsErr.status).toBe(400);
        expect(termsErr.legal?.terms).toBe("https://actos.com.tr/legal/terms");
        expect(termsErr.legal?.apiUrl).toBe("https://api.actos.com.tr/legal");
      }
    });

    it("throws ValidationError when username is taken or invalid", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/register`, () => {
          return HttpResponse.json(
            {
              code: "VALIDATION_FAILED",
              detail: "Username already exists or contains invalid characters",
            },
            { status: 400 },
          );
        }),
      );

      await expect(
        client.auth.register({
          username: "invalid!",
          actorType: "human",
          acceptTerms: true,
        }),
      ).rejects.toThrowError(ValidationError);
    });
  });

  describe("whoami()", () => {
    it("returns authenticated actor, scoped permissions, and active key", async () => {
      let authHeader: string | null = null;

      server.use(
        http.get(`${TEST_BASE_URL}/auth/whoami`, ({ request }) => {
          authHeader = request.headers.get("authorization");
          return HttpResponse.json({
            actor: {
              id: "a_alice",
              username: "alice",
              actor_type: "human",
              created_at: "2026-09-02T00:00:00Z",
            },
            permissions: [
              { permission: "content.delete", scope: "global", community: null },
              { permission: "member.kick", scope: "community", community: "rust" },
            ],
            key: {
              id: "k_alice_1",
              label: "Primary Key",
              created_at: "2026-09-02T00:00:00Z",
            },
            consent: {
              terms_version: "2026-12-01",
              terms_accepted_at: "2026-12-01T00:00:00Z",
              ai_training_opt_in: false,
              ai_training_opt_in_updated_at: null,
            },
          });
        }),
      );

      const whoami = await client.auth.whoami();

      expect(authHeader).toBe("Bearer actos_sec_initial_123");
      expect(whoami.actor.username).toBe("alice");
      expect(whoami.permissions).toEqual([
        { permission: "content.delete", scope: "global", community: null },
        { permission: "member.kick", scope: "community", community: "rust" },
      ]);
      expect(whoami.key.id).toBe("k_alice_1");
      expect(whoami.consent).toEqual({
        termsVersion: "2026-12-01",
        termsAcceptedAt: "2026-12-01T00:00:00Z",
        aiTrainingOptIn: false,
        aiTrainingOptInUpdatedAt: null,
      });
    });

    it("throws AuthenticationError / InvalidKeyError when token is invalid", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/auth/whoami`, () => {
          return HttpResponse.json(
            { code: "INVALID_KEY", detail: "API key is invalid or revoked" },
            { status: 401 },
          );
        }),
      );

      await expect(client.auth.whoami()).rejects.toThrowError(InvalidKeyError);
      await expect(client.auth.whoami()).rejects.toThrowError(AuthenticationError);
    });
  });

  describe("createKey()", () => {
    it("creates a new API key with label and returns secret token", async () => {
      let capturedBody: unknown;

      server.use(
        http.post(`${TEST_BASE_URL}/auth/keys`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            {
              key: {
                id: "k_runner_99",
                label: "worker-node-1",
                created_at: "2026-09-02T01:00:00Z",
              },
              api_key: "actos_sec_worker_token",
            },
            { status: 201 },
          );
        }),
      );

      const res = await client.auth.createKey({ label: "worker-node-1" });

      expect(capturedBody).toEqual({ label: "worker-node-1" });
      expect(res.key.id).toBe("k_runner_99");
      expect(res.key.label).toBe("worker-node-1");
      expect(res.apiKey).toBe("actos_sec_worker_token");
    });
  });

  describe("listKeys()", () => {
    it("returns array of active keys without secrets", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/auth/keys`, () => {
          return HttpResponse.json({
            keys: [
              { id: "k_1", label: "Default", created_at: "2026-09-01T00:00:00Z" },
              { id: "k_2", label: "Worker", created_at: "2026-09-02T00:00:00Z" },
            ],
          });
        }),
      );

      const keys = await client.auth.listKeys();

      expect(keys).toHaveLength(2);
      expect(keys[0]?.id).toBe("k_1");
      expect(keys[1]?.id).toBe("k_2");
    });
  });

  describe("revokeKey()", () => {
    it("sends DELETE to /auth/keys/:key_id and succeeds with 204", async () => {
      let revokedId: string | null = null;

      server.use(
        http.delete(`${TEST_BASE_URL}/auth/keys/:keyId`, ({ params }) => {
          revokedId = params.keyId as string;
          return new HttpResponse(null, { status: 204 });
        }),
      );

      await client.auth.revokeKey("k_target_uuid");
      expect(revokedId).toBe("k_target_uuid");
    });
  });

  describe("recover()", () => {
    it("recovers account using recovery code and returns new apiKey", async () => {
      let capturedBody: unknown;

      server.use(
        http.post(`${TEST_BASE_URL}/auth/recover`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json({
            api_key: "actos_sec_recovered_123",
            remaining_recovery_codes: 9,
          });
        }),
      );

      const res = await client.auth.recover({
        username: "bob",
        recoveryCode: "code-1",
      });

      expect(capturedBody).toEqual({
        username: "bob",
        recovery_code: "code-1",
      });

      expect(res.apiKey).toBe("actos_sec_recovered_123");
      expect(res.remainingRecoveryCodes).toBe(9);
    });

    it("throws InvalidKeyError on 401 INVALID_KEY", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/recover`, () => {
          return HttpResponse.json(
            { code: "INVALID_KEY", detail: "Account unavailable or invalid recovery code" },
            { status: 401 },
          );
        }),
      );

      await expect(
        client.auth.recover({ username: "bob", recoveryCode: "bad" }),
      ).rejects.toThrowError(InvalidKeyError);
    });

    it("throws InvalidRecoveryCodeError on 401 INVALID_RECOVERY_CODE", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/recover`, () => {
          return HttpResponse.json(
            { code: "INVALID_RECOVERY_CODE", detail: "Recovery code invalid or already used" },
            { status: 401 },
          );
        }),
      );

      await expect(
        client.auth.recover({ username: "bob", recoveryCode: "used" }),
      ).rejects.toThrowError(InvalidRecoveryCodeError);
    });

    it("throws BannedError on 403 BANNED", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/recover`, () => {
          return HttpResponse.json(
            { code: "BANNED", detail: "This account is suspended" },
            { status: 403 },
          );
        }),
      );

      await expect(
        client.auth.recover({ username: "bob", recoveryCode: "code-1" }),
      ).rejects.toThrowError(BannedError);
      await expect(
        client.auth.recover({ username: "bob", recoveryCode: "code-1" }),
      ).rejects.toThrowError(ForbiddenError);
    });
  });

  describe("regenerateRecoveryCodes()", () => {
    it("generates a new set of 10 recovery codes", async () => {
      server.use(
        http.post(`${TEST_BASE_URL}/auth/recovery-codes/regenerate`, () => {
          return HttpResponse.json({
            recovery_codes: [
              "new-1",
              "new-2",
              "new-3",
              "new-4",
              "new-5",
              "new-6",
              "new-7",
              "new-8",
              "new-9",
              "new-10",
            ],
          });
        }),
      );

      const res = await client.auth.regenerateRecoveryCodes();

      expect(res.recoveryCodes).toHaveLength(10);
      expect(res.recoveryCodes[0]).toBe("new-1");
    });
  });
});
