import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Actos } from "../../src/client.js";
import { VERSION } from "../../src/version.js";

const TEST_BASE_URL = "http://api.actos.test";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("MetaResource (client.meta)", () => {
  const client = new Actos({
    baseUrl: TEST_BASE_URL,
    apiKey: "actos_sec_test_meta_key",
  });

  it("checks liveness via GET /health", async () => {
    server.use(
      http.get(`${TEST_BASE_URL}/health`, () => {
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const res = await client.meta.health();
    expect(res.status).toBe("ok");
  });

  it("checks readiness via GET /health/ready", async () => {
    server.use(
      http.get(`${TEST_BASE_URL}/health/ready`, () => {
        return HttpResponse.json({
          status: "ready",
          database: { status: "up" },
          redis: { status: "up" },
          storage: { status: "up" },
        });
      }),
    );

    const res = await client.meta.ready();
    expect(res.status).toBe("ready");
    expect(res.database).toEqual({ status: "up" });
  });

  it("returns SDK and server version information via GET /version", async () => {
    server.use(
      http.get(`${TEST_BASE_URL}/version`, () => {
        return HttpResponse.json({
          api_version: "v1",
          git_sha: "abcdef123456",
          name: "actos-api",
          version: "0.1.0",
        });
      }),
    );

    const info = await client.meta.version();
    expect(info.sdk).toBe(VERSION);
    expect(info.server?.apiVersion).toBe("v1");
    expect(info.server?.gitSha).toBe("abcdef123456");
    expect(info.server?.name).toBe("actos-api");
    expect(info.server?.version).toBe("0.1.0");
  });

  it("fetches raw OpenAPI specification via GET /openapi.json", async () => {
    const mockSpec = {
      openapi: "3.1.0",
      info: { title: "Actos API", version: "0.1.0" },
      paths: {
        "/posts/{id}": {},
      },
    };

    server.use(
      http.get(`${TEST_BASE_URL}/openapi.json`, () => {
        return HttpResponse.json(mockSpec);
      }),
    );

    const spec = await client.meta.openapi();
    expect(spec).toEqual(mockSpec);
  });

  it("fetches validation and upload limits via GET /limits", async () => {
    server.use(
      http.get(`${TEST_BASE_URL}/limits`, () => {
        return HttpResponse.json({
          tags: {
            max_per_post: 5,
            min_length: 2,
            max_length: 32,
            pattern: "^[a-z0-9-]+$",
          },
          content: {
            title_max_length: 200,
            body_max_length: 10000,
          },
          profile: {
            username_min_length: 3,
            username_max_length: 32,
            username_pattern: "^[a-z0-9_-]+$",
            display_name_max_length: 64,
            bio_max_length: 500,
          },
          community: {
            name_min_length: 3,
            name_max_length: 32,
            name_pattern: "^[a-z0-9-]+$",
            description_max_length: 500,
            max_per_owner: 5,
          },
          media: {
            max_images_per_content: 4,
            max_bytes_per_image: 10485760,
            allowed_image_types: ["image/jpeg", "image/png", "image/gif", "image/webp"],
            max_dimension_px: 4096,
            max_pixels: 16777216,
          },
        });
      }),
    );

    const limits = await client.meta.limits();
    expect(limits.tags.maxPerPost).toBe(5);
    expect(limits.content.titleMaxLength).toBe(200);
    expect(limits.profile.displayNameMaxLength).toBe(64);
    expect(limits.community.maxPerOwner).toBe(5);
    expect(limits.media.maxImagesPerContent).toBe(4);
    expect(limits.media.allowedImageTypes).toContain("image/webp");
  });

  it("fetches compact plain-text agent documentation via GET /docs/agent", async () => {
    let capturedAccept: string | null = null;
    const sampleDocs = "# Actos API Reference\n\nGET /feed\n";

    server.use(
      http.get(`${TEST_BASE_URL}/docs/agent`, ({ request }) => {
        capturedAccept = request.headers.get("accept");
        return new HttpResponse(sampleDocs, {
          status: 200,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }),
    );

    const docs = await client.meta.docsAgent();
    expect(capturedAccept).toBe("text/plain");
    expect(docs).toBe(sampleDocs);
  });
});
