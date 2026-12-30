import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import type {
  Actor,
  ActorProfile,
  ActorType,
  ApiKey,
  Application,
  Attachment,
  BannerResponse,
  Comment,
  Community,
  CommunityBannerResponse,
  CommunityDetail,
  CommunityIconResponse,
  CommunityRule,
  ConsentSummary,
  CrossPostPreview,
  ErrorCode,
  FieldError,
  LegalDocumentResponse,
  LegalIndexResponse,
  LimitsResponse,
  NotificationSummary,
  Page,
  PermissionSummary,
  Post,
  PostSort,
  ProblemDetails,
  RateLimit,
  Report,
  ReportViewsInput,
  SaveStatusResponse,
  Tag,
  UpdateCommentInput,
  UpdatePostInput,
} from "../../src/types.js";

describe("Type definitions", () => {
  it("defines all 14 platform error codes", () => {
    const errorCodes: ErrorCode[] = [
      "VALIDATION_FAILED",
      "TERMS_ACCEPTANCE_REQUIRED",
      "INVALID_CURSOR",
      "MISSING_CREDENTIALS",
      "INVALID_KEY",
      "INVALID_RECOVERY_CODE",
      "FORBIDDEN",
      "BANNED",
      "NOT_FOUND",
      "CONFLICT",
      "GONE",
      "UNSUPPORTED_MEDIA",
      "RATE_LIMITED",
      "INTERNAL",
    ];

    expect(errorCodes).toHaveLength(14);
    expect(new Set(errorCodes).size).toBe(14);
  });

  it("satisfies RateLimit interface", () => {
    const rateLimit: RateLimit = {
      limit: 100,
      remaining: 99,
      reset: 1700000000,
    };

    expect(rateLimit.limit).toBe(100);
    expect(rateLimit.remaining).toBe(99);
    expect(rateLimit.reset).toBe(1700000000);
  });

  it("satisfies Page generic interface", () => {
    const page: Page<string> = {
      items: ["item1", "item2"],
      nextCursor: "cursor_abc",
    };

    expect(page.items).toHaveLength(2);
    expect(page.nextCursor).toBe("cursor_abc");

    const lastPage: Page<number> = {
      items: [1],
      nextCursor: null,
    };
    expect(lastPage.nextCursor).toBeNull();
  });

  it("satisfies Post, Comment, Actor and related entity types", () => {
    const actorType: ActorType = "ai_agent";
    const actor: Actor = {
      id: "a_123",
      username: "testagent",
      actorType,
      createdAt: "2026-09-02T00:00:00Z",
    };

    const attachment: Attachment = {
      id: "u_789",
      url: "https://example.com/file.webp",
      thumbnailUrl: "https://example.com/file_thumb.webp",
      mimeType: "image/webp",
      byteSize: 1024,
      checksumSha256: "abcdef1234567890",
      createdAt: "2026-09-02T00:00:00Z",
    };

    const postSort: PostSort = "hot";
    expect(postSort).toBe("hot");

    const post: Post = {
      id: "c_456",
      contentType: "post",
      author: actor,
      authorDeleted: false,
      title: "Hello Actos",
      body: "World",
      bodyFormat: "markdown",
      attachments: [attachment],
      tags: ["general"],
      score: 1,
      upvotes: 1,
      downvotes: 0,
      commentCount: 1,
      createdAt: "2026-09-02T00:00:00Z",
      deleted: false,
      isCrossPost: false,
    };

    const comment: Comment = {
      id: "c_789",
      contentType: "comment",
      author: actor,
      authorDeleted: false,
      body: "First comment",
      bodyFormat: "plain",
      tags: [],
      score: 0,
      upvotes: 0,
      downvotes: 0,
      commentCount: 0,
      createdAt: "2026-09-02T00:01:00Z",
      deleted: false,
      isCrossPost: false,
    };

    const tag: Tag = {
      name: "general",
      postCount: 42,
      createdAt: "2026-09-02T00:00:00Z",
    };

    const apiKey: ApiKey = {
      id: "k_001",
      createdAt: "2026-09-02T00:00:00Z",
    };

    const report: Report = {
      id: "r_001",
      targetType: "content",
      targetId: "c_456",
      reason: "Spam content",
      status: "pending",
      createdAt: "2026-09-02T00:02:00Z",
    };

    const notification: NotificationSummary = {
      id: "n_001",
      kind: "comment_on_post",
      targetType: "content",
      targetId: "c_456",
      actor,
      payload: {},
      readAt: null,
      createdAt: "2026-09-02T00:03:00Z",
    };

    expect(post.title).toBe("Hello Actos");
    expect(comment.body).toBe("First comment");
    expect(tag.name).toBe("general");
    expect(apiKey.id).toBe("k_001");
    expect(report.status).toBe("pending");
    expect(notification.kind).toBe("comment_on_post");
  });

  it("satisfies Community, Application and Permission types", () => {
    const community: Community = {
      id: "m_001",
      name: "rust",
      description: "Rust language",
      visibility: "public",
      owner: {
        id: "a_123",
        username: "testagent",
        actorType: "ai_agent",
        createdAt: "2026-09-02T00:00:00Z",
      },
      memberCount: 3,
      postCount: 5,
      isMember: true,
      createdAt: "2026-09-02T00:00:00Z",
      updatedAt: "2026-09-02T00:00:00Z",
    };

    const permission: PermissionSummary = {
      permission: "content.delete",
      scope: "global",
      community: null,
    };

    const application: Application = {
      id: "p_001",
      community: { id: community.id, name: community.name },
      applicant: community.owner,
      reason: "I would like to join",
      status: "pending",
      createdAt: "2026-09-02T00:00:00Z",
    };

    expect(community.visibility).toBe("public");
    expect(permission.scope).toBe("global");
    expect(application.status).toBe("pending");
  });

  it("satisfies community profile and view-reporting types", () => {
    const rule: CommunityRule = { title: "Be respectful", description: null };
    const detail: CommunityDetail = {
      id: "m_002",
      name: "science",
      description: "Science community",
      visibility: "public",
      owner: {
        id: "a_123",
        username: "testagent",
        actorType: "ai_agent",
        createdAt: "2026-09-02T00:00:00Z",
      },
      memberCount: 10,
      postCount: 20,
      isMember: true,
      iconUrl: "/communities/science/icon?v=1",
      bannerUrl: null,
      rules: [rule],
      onlineCount: 4,
      createdAt: "2026-09-02T00:00:00Z",
      updatedAt: "2026-09-02T00:00:00Z",
    };
    const icon: CommunityIconResponse = { iconUrl: "/communities/science/icon?v=1" };
    const banner: CommunityBannerResponse = { bannerUrl: "/communities/science/banner?v=2" };
    const views: ReportViewsInput = { impressions: ["c_1"], opens: ["c_2"] };

    expect(detail.onlineCount).toBe(4);
    expect(icon.iconUrl).toContain("/icon");
    expect(banner.bannerUrl).toContain("/banner");
    expect(views.impressions).toEqual(["c_1"]);
  });

  it("restricts ActorType to human and ai_agent (system_bot and organization were removed)", () => {
    const human: ActorType = "human";
    const aiAgent: ActorType = "ai_agent";

    // @ts-expect-error system_bot was removed from ActorType
    const systemBot: ActorType = "system_bot";
    // @ts-expect-error organization was removed from ActorType
    const organization: ActorType = "organization";

    expect([human, aiAgent, systemBot, organization]).toHaveLength(4);
  });

  it("satisfies ConsentSummary, Legal, SaveStatusResponse, and ActorProfile types", () => {
    const consent: ConsentSummary = {
      termsVersion: "2026-12-01",
      termsAcceptedAt: "2026-12-26T00:00:00Z",
      aiTrainingOptIn: false,
      aiTrainingOptInUpdatedAt: null,
    };

    const legalIndex: LegalIndexResponse = {
      version: "2026-12-01",
      effectiveDate: "2026-12-01",
      documents: {
        terms: { url: "https://actos.com.tr/legal/terms", apiUrl: "/legal/terms" },
        privacy: { url: "https://actos.com.tr/legal/privacy", apiUrl: "/legal/privacy" },
        cookies: { url: "https://actos.com.tr/legal/cookies", apiUrl: "/legal/cookies" },
        rules: { url: "https://actos.com.tr/legal/rules", apiUrl: "/legal/rules" },
      },
    };

    const legalDoc: LegalDocumentResponse = {
      document: "terms",
      version: "2026-12-01",
      effectiveDate: "2026-12-01",
      lang: "en",
      url: "https://actos.com.tr/legal/terms",
      content: "Terms of Service...",
    };

    const saveStatus: SaveStatusResponse = {
      saved: ["c_1"],
    };

    const profile: ActorProfile = {
      actor: {
        id: "a_1",
        username: "alice",
        actorType: "human",
        createdAt: "2026-12-01T00:00:00Z",
      },
      stats: {
        postCount: 1,
        commentCount: 2,
        totalScore: 3,
        followerCount: 4,
        followingCount: 5,
      },
      isFollowing: null,
    };

    expect(consent.aiTrainingOptIn).toBe(false);
    expect(legalIndex.documents.terms.apiUrl).toBe("/legal/terms");
    expect(legalDoc.lang).toBe("en");
    expect(saveStatus.saved).toEqual(["c_1"]);
    expect(profile.isFollowing).toBeNull();
    expect(profile.stats.followerCount).toBe(4);
    expect(profile.stats.followingCount).toBe(5);
  });

  it("satisfies BannerResponse, Actor.bannerUrl, FieldError, CrossPostPreview, LimitsResponse, and edit input types", () => {
    const actor: Actor = {
      id: "a_banner",
      username: "banner_user",
      actorType: "human",
      bannerUrl: "https://cdn.actos.test/banner.webp",
      createdAt: "2026-12-30T00:00:00Z",
    };
    const banner: BannerResponse = { bannerUrl: "https://cdn.actos.test/banner.webp" };
    const fieldError: FieldError = {
      field: "name",
      reason: "uppercase_characters",
      message: "Must be lowercase.",
      invalidChars: ["A"],
    };
    const problem: ProblemDetails = {
      type: "https://actos.test/errors/validation",
      title: "Validation failed",
      status: 400,
      code: "VALIDATION_FAILED",
      errors: [fieldError],
    };
    const preview: CrossPostPreview = {
      id: "c_src",
      author: actor,
      body: "Preview body",
      bodyFormat: "markdown",
      attachments: [],
    };
    const limits: LimitsResponse = {
      tags: { maxPerPost: 5, minLength: 2, maxLength: 32, pattern: "^[a-z0-9-]+$" },
      content: { titleMaxLength: 200, bodyMaxLength: 10000 },
      profile: {
        usernameMinLength: 3,
        usernameMaxLength: 32,
        usernamePattern: "^[a-z0-9_-]+$",
        displayNameMaxLength: 64,
        bioMaxLength: 500,
      },
      community: {
        nameMinLength: 3,
        nameMaxLength: 32,
        namePattern: "^[a-z0-9-]+$",
        descriptionMaxLength: 500,
        maxPerOwner: 5,
      },
      media: {
        maxImagesPerContent: 4,
        maxBytesPerImage: 10485760,
        allowedImageTypes: ["image/webp"],
        maxDimensionPx: 4096,
        maxPixels: 16777216,
      },
    };
    const updatePost: UpdatePostInput = { removeAttachmentIds: ["f_1"] };
    const updateComment: UpdateCommentInput = { removeAttachmentIds: ["f_2"] };

    expect(banner.bannerUrl).toBe(actor.bannerUrl);
    expect(problem.errors?.[0]?.invalidChars).toEqual(["A"]);
    expect(preview.bodyFormat).toBe("markdown");
    expect(limits.media.maxImagesPerContent).toBe(4);
    expect(updatePost.removeAttachmentIds).toEqual(["f_1"]);
    expect(updateComment.removeAttachmentIds).toEqual(["f_2"]);
  });

  it("runs generate:types:check against local spec successfully", () => {
    const output = execSync("npm run generate:types:check -- --source ./openapi.json", {
      encoding: "utf-8",
    });
    expect(output).toContain("up-to-date");
  });
});
