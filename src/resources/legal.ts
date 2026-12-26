import type {
  GetLegalDocumentOptions,
  LegalDocumentResponse,
  LegalDocumentSlug,
  LegalIndexResponse,
} from "../types.js";
import { BaseResource } from "./base.js";

/**
 * Published legal documents and version index.
 * Corresponds to `/legal` and `/legal/{doc}` endpoints in the Actos API.
 */
export class LegalResource extends BaseResource {
  /**
   * List published legal documents and the current legal version.
   * Public endpoint (no authentication required).
   *
   * @returns Current legal version, effective date, and links to all documents
   */
  async index(): Promise<LegalIndexResponse> {
    const res = await this.transport.request<LegalIndexResponse>({
      method: "GET",
      path: "/legal",
    });
    return res.data;
  }

  /**
   * Read a published legal document by slug.
   * Public endpoint (no authentication required).
   *
   * @param doc - Document slug: `"terms"`, `"privacy"`, `"cookies"`, or `"rules"`
   * @param options - Optional language override (`"tr"` or `"en"`)
   * @returns Legal document metadata, URL, and full text content
   */
  async get(
    doc: LegalDocumentSlug,
    options?: GetLegalDocumentOptions,
  ): Promise<LegalDocumentResponse> {
    const query: Record<string, unknown> | undefined = options?.lang
      ? { lang: options.lang }
      : undefined;

    const res = await this.transport.request<LegalDocumentResponse>({
      method: "GET",
      path: `/legal/${encodeURIComponent(doc)}`,
      query,
    });
    return res.data;
  }
}
