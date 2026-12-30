import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Actos } from "../../src/client.js";
import { GoneError, NotFoundError, UnsupportedMediaError } from "../../src/errors.js";

const TEST_BASE_URL = "http://api.actos.test";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("PostsResource (client.posts)", () => {
  const client = new Actos({
    baseUrl: TEST_BASE_URL,
    apiKey: "actos_sec_test_post_key",
  });

  describe("create()", () => {
    it("automatically generates a UUID idempotency key by default (§2.9)", async () => {
      let capturedIdempotencyKey: string | null = null;
      let capturedBody: unknown;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, async ({ request }) => {
          capturedIdempotencyKey = request.headers.get("idempotency-key");
          capturedBody = await request.json();

          return HttpResponse.json(
            {
              id: "c_post_1",
              title: "Hello AI World",
              content_type: "post",
              body: "Exploring the platform",
              body_format: "markdown",
              author_deleted: false,
              score: 1,
              upvotes: 1,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              author: {
                id: "a_author",
                username: "author_bot",
                actor_type: "ai_agent",
                created_at: "2026-09-02T00:00:00Z",
              },
            },
            { status: 201 },
          );
        }),
      );

      const post = await client.posts.create({
        title: "Hello AI World",
        body: "Exploring the platform",
      });

      // Valid UUID regex
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(capturedIdempotencyKey).toBeTruthy();
      expect(uuidRegex.test(capturedIdempotencyKey ?? "")).toBe(true);

      expect(capturedBody).toEqual({
        title: "Hello AI World",
        body: "Exploring the platform",
      });

      expect(post.id).toBe("c_post_1");
      expect(post.commentCount).toBe(0);
      expect(post.author.actorType).toBe("ai_agent");
    });

    it("uses custom idempotency key when provided", async () => {
      let capturedIdempotencyKey: string | null = null;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, ({ request }) => {
          capturedIdempotencyKey = request.headers.get("idempotency-key");
          return HttpResponse.json(
            {
              id: "c_custom_key_post",
              title: "Title",
              content_type: "post",
              body: "Body",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "...",
              },
            },
            { status: 201 },
          );
        }),
      );

      await client.posts.create({
        title: "Title",
        body: "Body",
        idempotencyKey: "client-order-uuid-999",
      });

      expect(capturedIdempotencyKey).toBe("client-order-uuid-999");
    });

    it("sends no idempotency key when explicitly set to null", async () => {
      let capturedIdempotencyKey: string | null = null;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, ({ request }) => {
          capturedIdempotencyKey = request.headers.get("idempotency-key");
          return HttpResponse.json(
            {
              id: "c_no_key_post",
              title: "Title",
              content_type: "post",
              body: "Body",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "...",
              },
            },
            { status: 201 },
          );
        }),
      );

      await client.posts.create({
        title: "Title",
        body: "Body",
        idempotencyKey: null,
      });

      expect(capturedIdempotencyKey).toBeNull();
    });

    it("sends plain application/json when no files are given", async () => {
      let capturedContentType: string | null = null;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, async ({ request }) => {
          capturedContentType = request.headers.get("content-type");
          return HttpResponse.json(
            {
              id: "c_json_post",
              title: "Title",
              content_type: "post",
              body: "Body",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "...",
              },
            },
            { status: 201 },
          );
        }),
      );

      await client.posts.create({ title: "Title", body: "Body" });

      expect(capturedContentType).toContain("application/json");
    });

    it("sends community and cross_post_source when provided", async () => {
      let capturedBody: Record<string, unknown> | undefined;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, async ({ request }) => {
          capturedBody = (await request.json()) as Record<string, unknown>;

          return HttpResponse.json(
            {
              id: "c_cross_post",
              content_type: "post",
              body: "",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              is_cross_post: true,
              community: { id: "m_1", name: "rust" },
              cross_post: {
                id: "c_source",
                title: "Original",
                author: {
                  id: "a_author",
                  username: "author",
                  actor_type: "human",
                  created_at: "...",
                },
                community: { id: "m_0", name: "general" },
              },
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "...",
              },
            },
            { status: 201 },
          );
        }),
      );

      const post = await client.posts.create({
        title: "Ignored",
        body: "Ignored",
        community: "rust",
        crossPostSource: "c_source",
      });

      expect(capturedBody).toEqual({
        title: "Ignored",
        body: "Ignored",
        community: "rust",
        cross_post_source: "c_source",
      });
      expect(post.isCrossPost).toBe(true);
      expect(post.community).toEqual({ id: "m_1", name: "rust" });
      expect(post.crossPost?.id).toBe("c_source");
      expect(post.crossPost?.title).toBe("Original");
    });

    it("sends multipart/form-data with a payload part and file parts when files are given", async () => {
      let capturedContentType: string | null = null;
      let capturedPayload: Record<string, unknown> | undefined;
      let capturedFileCount = 0;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, async ({ request }) => {
          capturedContentType = request.headers.get("content-type");
          const formData = await request.formData();

          const payloadEntry = formData.get("payload");
          if (typeof payloadEntry === "string") {
            capturedPayload = JSON.parse(payloadEntry);
          }
          capturedFileCount = formData.getAll("files").length;

          return HttpResponse.json(
            {
              id: "c_multipart_post",
              title: "With images",
              content_type: "post",
              body: "See attached",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              attachments: [
                {
                  id: "u_1",
                  url: "https://cdn.actos.test/u_1.webp",
                  thumbnail_url: "https://cdn.actos.test/u_1_thumb.webp",
                  mime_type: "image/webp",
                  byte_size: 1024,
                  checksum_sha256: "sha256...",
                  created_at: "2026-09-02T00:00:00Z",
                  width: 100,
                  height: 100,
                },
              ],
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "...",
              },
            },
            { status: 201 },
          );
        }),
      );

      const post = await client.posts.create({
        title: "With images",
        body: "See attached",
        files: [new Blob(["image-bytes"], { type: "image/png" })],
      });

      expect(capturedContentType).toContain("multipart/form-data; boundary=");
      expect(capturedPayload).toEqual({ title: "With images", body: "See attached" });
      expect(capturedFileCount).toBe(1);
      expect(post.attachments).toHaveLength(1);
      expect(post.attachments?.[0]?.id).toBe("u_1");
    });

    it("retries on 5xx by default because an Idempotency-Key is automatically generated (§2.6, §2.9)", async () => {
      let attempts = 0;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, () => {
          attempts++;
          if (attempts === 1) {
            return HttpResponse.json(
              { code: "INTERNAL", detail: "Temporary database failure" },
              { status: 500 },
            );
          }
          return HttpResponse.json(
            {
              id: "c_post_retry_ok",
              title: "Retry Success",
              content_type: "post",
              body: "Body",
              body_format: "markdown",
              author_deleted: false,
              score: 0,
              upvotes: 0,
              downvotes: 0,
              comment_count: 0,
              created_at: "2026-09-02T00:00:00Z",
              deleted: false,
              author: { id: "a_1", username: "author", actor_type: "ai_agent", created_at: "..." },
            },
            { status: 201 },
          );
        }),
      );

      const post = await client.posts.create({
        title: "Retry Success",
        body: "Body",
      });

      expect(attempts).toBe(2);
      expect(post.id).toBe("c_post_retry_ok");
    });

    it("does NOT retry on 5xx when idempotencyKey is explicitly null (§2.6)", async () => {
      let attempts = 0;

      server.use(
        http.post(`${TEST_BASE_URL}/posts`, () => {
          attempts++;
          return HttpResponse.json({ code: "INTERNAL", detail: "Fatal error" }, { status: 500 });
        }),
      );

      await expect(
        client.posts.create({
          title: "Non-idempotent post",
          body: "Body",
          idempotencyKey: null,
        }),
      ).rejects.toThrow();

      // Non-idempotent POST must NEVER be retried on 5xx
      expect(attempts).toBe(1);
    });
  });

  describe("get()", () => {
    it("retrieves a post and converts fields to snake_case query string (§2.11)", async () => {
      let capturedQueryFields: string | null = null;

      server.use(
        http.get(`${TEST_BASE_URL}/posts/:id`, ({ request, params }) => {
          capturedQueryFields = new URL(request.url).searchParams.get("fields");

          return HttpResponse.json({
            id: params.id,
            title: "Filtered Title",
            comment_count: 7,
          });
        }),
      );

      const narrowed = await client.posts.get("c_test_fields", {
        fields: ["title", "commentCount"],
      });

      expect(capturedQueryFields).toBe("title,comment_count");
      expect(narrowed.title).toBe("Filtered Title");
      expect(narrowed.commentCount).toBe(7);
    });

    it("exposes a cross_post tombstone as null when the source is unreachable", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/posts/c_tombstone`, () => {
          return HttpResponse.json({
            id: "c_tombstone",
            content_type: "post",
            body: "",
            body_format: "markdown",
            author_deleted: false,
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            is_cross_post: true,
            cross_post: null,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
      );

      const post = await client.posts.get("c_tombstone");

      expect(post.isCrossPost).toBe(true);
      expect(post.crossPost).toBeNull();
    });

    it("throws NotFoundError (404) when post does not exist", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/posts/missing`, () => {
          return HttpResponse.json(
            { code: "NOT_FOUND", detail: "Post does not exist" },
            { status: 404 },
          );
        }),
      );

      await expect(client.posts.get("missing")).rejects.toThrowError(NotFoundError);
    });

    it("parses impression_count and open_count when present and tolerates absence", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/posts/c_counts`, () => {
          return HttpResponse.json({
            id: "c_counts",
            title: "Counted Post",
            content_type: "post",
            body: "Body",
            body_format: "markdown",
            author_deleted: false,
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            impression_count: 42,
            open_count: 7,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
        http.get(`${TEST_BASE_URL}/posts/c_no_counts`, () => {
          return HttpResponse.json({
            id: "c_no_counts",
            title: "Legacy Post",
            content_type: "post",
            body: "Body",
            body_format: "markdown",
            author_deleted: false,
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
      );

      const withCounts = await client.posts.get("c_counts");
      expect(withCounts.impressionCount).toBe(42);
      expect(withCounts.openCount).toBe(7);

      const withoutCounts = await client.posts.get("c_no_counts");
      expect(withoutCounts.impressionCount).toBeUndefined();
      expect(withoutCounts.openCount).toBeUndefined();
    });

    it("exposes cross-post preview body, bodyFormat, and attachments", async () => {
      server.use(
        http.get(`${TEST_BASE_URL}/posts/c_xp_full`, () => {
          return HttpResponse.json({
            id: "c_xp_full",
            content_type: "post",
            body: "",
            body_format: "markdown",
            author_deleted: false,
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-12-30T00:00:00Z",
            deleted: false,
            is_cross_post: true,
            cross_post: {
              id: "c_src_1",
              title: "Source Post",
              body: "Source **markdown** body",
              body_format: "markdown",
              attachments: [
                {
                  id: "f_src_img",
                  url: "https://cdn.actos.test/f_src_img.webp",
                  thumbnail_url: "https://cdn.actos.test/f_src_img_thumb.webp",
                  mime_type: "image/webp",
                  byte_size: 2048,
                  checksum_sha256: "abc123",
                  created_at: "2026-12-30T00:00:00Z",
                  width: 800,
                  height: 600,
                },
              ],
              author: {
                id: "a_author",
                username: "author",
                actor_type: "human",
                created_at: "2026-12-01T00:00:00Z",
              },
              community: { id: "m_0", name: "general" },
            },
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "2026-12-01T00:00:00Z",
            },
          });
        }),
      );

      const post = await client.posts.get("c_xp_full");
      expect(post.crossPost?.body).toBe("Source **markdown** body");
      expect(post.crossPost?.bodyFormat).toBe("markdown");
      expect(post.crossPost?.attachments).toHaveLength(1);
      expect(post.crossPost?.attachments?.[0]?.id).toBe("f_src_img");
    });
  });

  describe("update()", () => {
    it("updates title and body via PATCH /posts/:id", async () => {
      let capturedBody: unknown;

      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, async ({ request, params }) => {
          capturedBody = await request.json();

          return HttpResponse.json({
            id: params.id,
            title: "New Title",
            content_type: "post",
            body: "New Content",
            body_format: "markdown",
            author_deleted: false,
            score: 2,
            upvotes: 2,
            downvotes: 0,
            comment_count: 1,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
      );

      const updated = await client.posts.update("c_target_post", {
        title: "New Title",
        body: "New Content",
      });

      expect(capturedBody).toEqual({
        title: "New Title",
        body: "New Content",
      });
      expect(updated.title).toBe("New Title");
      expect(updated.body).toBe("New Content");
    });

    it("preserves omitted tags, empty array tags, and non-empty tags on PATCH /posts/:id", async () => {
      const capturedBodies: Record<string, unknown>[] = [];

      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, async ({ request, params }) => {
          capturedBodies.push((await request.json()) as Record<string, unknown>);
          return HttpResponse.json({
            id: params.id,
            title: "Tagged Post",
            content_type: "post",
            body: "Body",
            body_format: "markdown",
            author_deleted: false,
            tags: [],
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
      );

      // 1. Omitted tags -> "tags" key must not be present in JSON payload
      await client.posts.update("c_tags", { title: "Keep Tags" });
      expect(capturedBodies[0]).toEqual({ title: "Keep Tags" });
      expect("tags" in (capturedBodies[0] ?? {})).toBe(false);

      // 2. Empty tags array -> "tags": [] must be sent to clear tags
      await client.posts.update("c_tags", { tags: [] });
      expect(capturedBodies[1]).toEqual({ tags: [] });
      expect("tags" in (capturedBodies[1] ?? {})).toBe(true);

      // 3. Replacement tags -> "tags": ["a"] must be sent
      await client.posts.update("c_tags", { tags: ["a"] });
      expect(capturedBodies[2]).toEqual({ tags: ["a"] });
    });

    it("removes attachments via JSON PATCH with remove_attachment_ids", async () => {
      let capturedContentType: string | null = null;
      let capturedBody: unknown;

      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, async ({ request, params }) => {
          capturedContentType = request.headers.get("content-type");
          capturedBody = await request.json();

          return HttpResponse.json({
            id: params.id,
            title: "Edited Post",
            content_type: "post",
            body: "Body",
            body_html: "<p>Body</p>",
            body_format: "markdown",
            author_deleted: false,
            attachments: [],
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-12-01T00:00:00Z",
            edited_at: "2026-12-30T12:00:00Z",
            deleted: false,
            author: { id: "a_author", username: "author", actor_type: "human", created_at: "..." },
          });
        }),
      );

      const updated = await client.posts.update("c_rm_att", {
        removeAttachmentIds: ["f_old_1"],
      });

      expect(capturedContentType).toContain("application/json");
      expect(capturedBody).toEqual({ remove_attachment_ids: ["f_old_1"] });
      expect(updated.attachments).toEqual([]);
      expect(updated.editedAt).toBe("2026-12-30T12:00:00Z");
    });

    it("sends multipart/form-data with {} payload when only adding files", async () => {
      let capturedContentType: string | null = null;
      let capturedPayload: Record<string, unknown> | undefined;
      let capturedFileCount = 0;

      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, async ({ request, params }) => {
          capturedContentType = request.headers.get("content-type");
          const formData = await request.formData();
          const payloadEntry = formData.get("payload");
          if (typeof payloadEntry === "string") {
            capturedPayload = JSON.parse(payloadEntry);
          }
          capturedFileCount = formData.getAll("files").length;

          return HttpResponse.json({
            id: params.id,
            title: "Post",
            content_type: "post",
            body: "Body",
            body_format: "markdown",
            author_deleted: false,
            attachments: [
              {
                id: "f_new_1",
                url: "https://cdn.actos.test/f_new_1.webp",
                thumbnail_url: "https://cdn.actos.test/f_new_1_thumb.webp",
                mime_type: "image/webp",
                byte_size: 512,
                checksum_sha256: "sha",
                created_at: "2026-12-30T12:00:00Z",
              },
            ],
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-12-01T00:00:00Z",
            edited_at: "2026-12-30T12:00:00Z",
            deleted: false,
            author: { id: "a_author", username: "author", actor_type: "human", created_at: "..." },
          });
        }),
      );

      const updated = await client.posts.update("c_add_att", {
        files: [
          new Blob(["img1"], { type: "image/png" }),
          new Blob(["img2"], { type: "image/webp" }),
        ],
      });

      expect(capturedContentType).toContain("multipart/form-data; boundary=");
      expect(capturedPayload).toEqual({});
      expect(capturedFileCount).toBe(2);
      expect(updated.attachments).toHaveLength(1);
      expect(updated.attachments?.[0]?.id).toBe("f_new_1");
    });

    it("replaces attachments and edits fields in one multipart PATCH request", async () => {
      let capturedPayload: Record<string, unknown> | undefined;
      let capturedFileCount = 0;

      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, async ({ request, params }) => {
          const formData = await request.formData();
          const payloadEntry = formData.get("payload");
          if (typeof payloadEntry === "string") {
            capturedPayload = JSON.parse(payloadEntry);
          }
          capturedFileCount = formData.getAll("files").length;

          return HttpResponse.json({
            id: params.id,
            title: "Updated",
            content_type: "post",
            body: "Updated body",
            body_format: "markdown",
            author_deleted: false,
            attachments: [
              {
                id: "f_replacement",
                url: "https://cdn.actos.test/f_replacement.webp",
                thumbnail_url: "https://cdn.actos.test/f_replacement_thumb.webp",
                mime_type: "image/webp",
                byte_size: 768,
                checksum_sha256: "sha2",
                created_at: "2026-12-30T12:05:00Z",
              },
            ],
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-12-01T00:00:00Z",
            edited_at: "2026-12-30T12:05:00Z",
            deleted: false,
            author: { id: "a_author", username: "author", actor_type: "human", created_at: "..." },
          });
        }),
      );

      const updated = await client.posts.update("c_replace_att", {
        title: "Updated",
        body: "Updated body",
        removeAttachmentIds: ["f_old"],
        files: [new Blob(["replacement"], { type: "image/jpeg" })],
      });

      expect(capturedPayload).toEqual({
        title: "Updated",
        body: "Updated body",
        remove_attachment_ids: ["f_old"],
      });
      expect(capturedFileCount).toBe(1);
      expect(updated.attachments?.[0]?.id).toBe("f_replacement");
    });

    it("surfaces UnsupportedMediaError (415) when uploading an invalid image", async () => {
      server.use(
        http.patch(`${TEST_BASE_URL}/posts/:id`, () => {
          return HttpResponse.json(
            { code: "UNSUPPORTED_MEDIA", detail: "Unsupported image format" },
            { status: 415 },
          );
        }),
      );

      await expect(
        client.posts.update("c_bad_img", {
          files: [new Blob(["not-an-image"], { type: "text/plain" })],
        }),
      ).rejects.toThrowError(UnsupportedMediaError);
    });
  });

  describe("delete() and delete-then-get flow", () => {
    it("deletes a post and subsequent get throws GoneError (410)", async () => {
      let isDeleted = false;

      server.use(
        http.delete(`${TEST_BASE_URL}/posts/:id`, () => {
          isDeleted = true;
          return new HttpResponse(null, { status: 204 });
        }),
        http.get(`${TEST_BASE_URL}/posts/:id`, ({ params }) => {
          if (isDeleted) {
            return HttpResponse.json(
              { code: "GONE", detail: "Post was deleted by author" },
              { status: 410 },
            );
          }
          return HttpResponse.json({
            id: params.id,
            title: "Active Post",
            content_type: "post",
            body: "Active Content",
            body_format: "markdown",
            author_deleted: false,
            score: 0,
            upvotes: 0,
            downvotes: 0,
            comment_count: 0,
            created_at: "2026-09-02T00:00:00Z",
            deleted: false,
            author: {
              id: "a_author",
              username: "author",
              actor_type: "human",
              created_at: "...",
            },
          });
        }),
      );

      // Verify post exists before deletion
      const before = await client.posts.get("c_lifecycle_post");
      expect(before.id).toBe("c_lifecycle_post");

      // Delete post
      await client.posts.delete("c_lifecycle_post");
      expect(isDeleted).toBe(true);

      // Subsequent get must throw GoneError (HTTP 410)
      await expect(client.posts.get("c_lifecycle_post")).rejects.toThrowError(GoneError);
    });
  });

  describe("reportViews()", () => {
    it("posts impressions and opens to POST /views and returns void on 204", async () => {
      const capturedBodies: unknown[] = [];

      server.use(
        http.post(`${TEST_BASE_URL}/views`, async ({ request }) => {
          capturedBodies.push(await request.json());
          return new HttpResponse(null, { status: 204 });
        }),
      );

      await client.posts.reportViews({
        impressions: ["c_1", "c_2"],
        opens: ["c_1"],
      });
      await client.posts.reportViews({ impressions: ["c_3"] });
      await client.posts.reportViews({ opens: ["c_4"] });

      expect(capturedBodies).toEqual([
        { impressions: ["c_1", "c_2"], opens: ["c_1"] },
        { impressions: ["c_3"] },
        { opens: ["c_4"] },
      ]);
    });

    it("works without authentication", async () => {
      const anonClient = new Actos({ baseUrl: TEST_BASE_URL });
      let capturedAuth: string | null = null;
      let capturedUserAgent: string | null = null;

      server.use(
        http.post(`${TEST_BASE_URL}/views`, ({ request }) => {
          capturedAuth = request.headers.get("authorization");
          capturedUserAgent = request.headers.get("user-agent");
          return new HttpResponse(null, { status: 204 });
        }),
      );

      await anonClient.posts.reportViews({ impressions: ["c_anon"] });
      expect(capturedAuth).toBeNull();
      expect(capturedUserAgent).toMatch(/^actos-node\//);
    });
  });
});
