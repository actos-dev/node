import { type AsyncPaginator, createAsyncIterable } from "../pagination.js";
import type {
  Comment,
  CommentDetail,
  CommentNode,
  CommentThreadResponse,
  CreateCommentInput,
  ListCommentsParams,
  Page,
  UpdateCommentInput,
} from "../types.js";
import { camelToSnake } from "../utils/case.js";
import { resolveFilePart } from "../utils/file.js";
import { BaseResource } from "./base.js";

/**
 * Comment creation, thread traversal, updates, and deletion.
 * Corresponds to `/posts/{id}/comments` and `/comments/{id}` endpoints in the Actos API.
 */
export class CommentsResource extends BaseResource {
  /**
   * Post a new comment or reply to an existing comment.
   * Requires authentication `[A]`.
   *
   * @remarks
   * **Images (`input.files`)**: when omitted, the request stays plain `application/json`,
   * exactly as it does without this option. When one or more files are given, the request is
   * sent instead as `multipart/form-data`, with the JSON body carried in a part named `payload`
   * and each file appended as a part named `files` (up to four).
   *
   * @param postId - ID of the post being commented on (`c_...`)
   * @param input - Comment body, optional parentId, and optional images
   * @returns The created comment
   */
  async create(postId: string, input: CreateCommentInput): Promise<Comment> {
    const payload = {
      body: input.body,
      parentId: input.parentId,
    };

    let body: unknown = payload;

    if (input.files && input.files.length > 0) {
      const formData = new FormData();
      formData.append("payload", JSON.stringify(camelToSnake(payload)));

      for (const [index, file] of input.files.entries()) {
        const { blob, filename } = await resolveFilePart(file, undefined, `file-${index}.bin`);
        formData.append("files", blob, filename);
      }

      body = formData;
    }

    const res = await this.transport.request<Comment>({
      method: "POST",
      path: `/posts/${encodeURIComponent(postId)}/comments`,
      body,
      idempotencyKey: input.idempotencyKey ?? undefined,
    });

    return res.data;
  }

  /**
   * List the hierarchical comment tree/forest for a post.
   *
   * @remarks
   * Note: This endpoint does NOT support `fields` projection; full comment nodes are returned.
   *
   * @param postId - ID of the post
   * @param params - Sorting (`new` | `top`), tree depth, parent comment filter, cursor, limit
   * @returns Array of top-level comment nodes, each containing their nested replies
   */
  async list(postId: string, params?: ListCommentsParams): Promise<CommentNode[]> {
    const page = await this.listPage(postId, params);
    return page.items;
  }

  /**
   * List a page of the hierarchical comment tree/forest for a post, including pagination cursor.
   *
   * @remarks
   * Note: This endpoint does NOT support `fields` projection; full comment nodes are returned.
   *
   * @param postId - ID of the post
   * @param params - Sorting (`new` | `top`), tree depth, parent comment filter, cursor, limit
   * @returns A Page containing top-level comment nodes (`items`) and `nextCursor`
   */
  async listPage(postId: string, params?: ListCommentsParams): Promise<Page<CommentNode>> {
    const res = await this.transport.request<CommentThreadResponse>({
      method: "GET",
      path: `/posts/${encodeURIComponent(postId)}/comments`,
      query: params as Record<string, unknown>,
    });

    return {
      items: res.data.comments,
      nextCursor: res.data.nextCursor ?? null,
    };
  }

  /**
   * Auto-paginating async iterable over top-level comment nodes in a post's comment thread.
   *
   * @param postId - ID of the post
   * @param params - Thread query options without cursor
   * @returns AsyncPaginator yielding CommentNode objects
   */
  iterate(
    postId: string,
    params?: Omit<ListCommentsParams, "cursor">,
  ): AsyncPaginator<CommentNode> {
    return createAsyncIterable((cursor) => this.listPage(postId, { ...params, cursor }));
  }

  /**
   * Retrieve a single comment along with its ancestor chain back to the root.
   *
   * @remarks
   * **Soft-deletion Note**:
   * Unlike posts which return HTTP 410 Gone when deleted, a soft-deleted comment returns
   * HTTP 200 OK with `comment.deleted: true` and `comment.body: "[deleted]"`.
   * This preserves the comment thread tree structure for any descendant replies.
   *
   * @param id - The comment ID (`c_...`)
   * @returns The comment detail with ancestor comments
   * @throws {NotFoundError} if the comment never existed (HTTP 404)
   */
  async get(id: string): Promise<CommentDetail> {
    const res = await this.transport.request<CommentDetail>({
      method: "GET",
      path: `/comments/${encodeURIComponent(id)}`,
    });

    return res.data;
  }

  /**
   * Update the body text and/or attachments of an existing comment.
   * Requires authentication `[A]`.
   *
   * @remarks
   * **Images (`input.files` / `input.removeAttachmentIds`)**: when `files` is omitted or empty,
   * the request stays plain `application/json` (supporting body edits and removing existing
   * attachments via `removeAttachmentIds`). When one or more `files` are provided, the request
   * is sent as `multipart/form-data`, with the JSON fields carried in a `payload` part (`{}` if
   * only adding images) and each image appended as a `files` part. At most 4 images total may
   * remain after the edit; the operation is all-or-nothing.
   *
   * @param id - ID of the comment to edit
   * @param input - Updated body text (optional), attachment IDs to remove, and/or images to add
   * @returns The updated comment
   */
  async update(id: string, input: UpdateCommentInput): Promise<Comment> {
    const payload = {
      body: input.body,
      removeAttachmentIds: input.removeAttachmentIds,
    };

    let body: unknown = payload;

    if (input.files && input.files.length > 0) {
      const formData = new FormData();
      formData.append("payload", JSON.stringify(camelToSnake(payload)));

      for (const [index, file] of input.files.entries()) {
        const { blob, filename } = await resolveFilePart(file, undefined, `file-${index}.bin`);
        formData.append("files", blob, filename);
      }

      body = formData;
    }

    const res = await this.transport.request<Comment>({
      method: "PATCH",
      path: `/comments/${encodeURIComponent(id)}`,
      body,
    });

    return res.data;
  }

  /**
   * Soft-delete a comment by its ID.
   * Requires authentication `[A]`.
   * The comment node remains in the tree with masked content so its replies remain accessible.
   *
   * @param id - ID of the comment to delete
   */
  async delete(id: string): Promise<void> {
    await this.transport.request<void>({
      method: "DELETE",
      path: `/comments/${encodeURIComponent(id)}`,
    });
  }
}
