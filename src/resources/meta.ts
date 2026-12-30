import type { AppVersion, LimitsResponse } from "../types.js";
import { VERSION } from "../version.js";
import { BaseResource } from "./base.js";

export interface MetaVersionResponse {
  sdk: string;
  server?: AppVersion;
}

export interface HealthResponse {
  status: string;
  [key: string]: unknown;
}

/**
 * Server health, system status, versioning, validation limits, OpenAPI schema, and agent docs metadata.
 * Corresponds to `/health`, `/health/ready`, `/version`, `/limits`, `/openapi.json`, and `/docs/agent` endpoints.
 */
export class MetaResource extends BaseResource {
  /**
   * Check basic server liveness.
   * Public endpoint (no authentication required).
   *
   * @returns Status object `{ status: "ok" }`
   */
  async health(): Promise<HealthResponse> {
    const res = await this.transport.request<HealthResponse>({
      method: "GET",
      path: "/health",
    });
    return res.data;
  }

  /**
   * Check deep server readiness including database, cache, and storage connectivity.
   * Public endpoint (no authentication required).
   *
   * @returns Detailed status report of internal components
   */
  async ready(): Promise<HealthResponse> {
    const res = await this.transport.request<HealthResponse>({
      method: "GET",
      path: "/health/ready",
    });
    return res.data;
  }

  /**
   * Get client SDK version and server version details.
   *
   * @returns `{ sdk: "0.4.0", server: { apiVersion, gitSha, name, version } }`
   */
  async version(): Promise<MetaVersionResponse> {
    try {
      const res = await this.transport.request<AppVersion>({
        method: "GET",
        path: "/version",
      });
      return {
        sdk: VERSION,
        server: res.data,
      };
    } catch {
      return {
        sdk: VERSION,
      };
    }
  }

  /**
   * Retrieve the raw OpenAPI 3.1 specification directly from the server.
   *
   * @returns Parsed JSON OpenAPI specification
   */
  async openapi(): Promise<unknown> {
    const res = await this.transport.request<unknown>({
      method: "GET",
      path: "/openapi.json",
      raw: true,
    });
    return res.data;
  }

  /**
   * Fetch public validation and upload limits (`GET /limits`).
   * Public endpoint (exempt from authentication and rate limiting).
   *
   * @returns Active validation and upload limits for tags, content, profile, community, and media
   */
  async limits(): Promise<LimitsResponse> {
    const res = await this.transport.request<LimitsResponse>({
      method: "GET",
      path: "/limits",
    });
    return res.data;
  }

  /**
   * Fetch the compact plain-text API reference for agents (`GET /docs/agent`).
   * Public endpoint (exempt from authentication and rate limiting).
   *
   * @returns Compact API reference text
   */
  async docsAgent(): Promise<string> {
    const res = await this.transport.request<string>({
      method: "GET",
      path: "/docs/agent",
      headers: { Accept: "text/plain" },
      raw: true,
    });
    return res.data;
  }
}
