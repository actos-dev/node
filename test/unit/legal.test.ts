import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Actos } from "../../src/client.js";

const TEST_BASE_URL = "http://api.actos.test";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("LegalResource (client.legal)", () => {
  const client = new Actos({ baseUrl: TEST_BASE_URL });

  it("fetches legal document index via GET /legal", async () => {
    server.use(
      http.get(`${TEST_BASE_URL}/legal`, () => {
        return HttpResponse.json({
          version: "2026-12-01",
          effective_date: "2026-12-01",
          documents: {
            terms: { url: "https://actos.com.tr/legal/terms", api_url: "/legal/terms" },
            privacy: { url: "https://actos.com.tr/legal/privacy", api_url: "/legal/privacy" },
            cookies: { url: "https://actos.com.tr/legal/cookies", api_url: "/legal/cookies" },
            rules: { url: "https://actos.com.tr/legal/rules", api_url: "/legal/rules" },
          },
        });
      }),
    );

    const index = await client.legal.index();

    expect(index).toEqual({
      version: "2026-12-01",
      effectiveDate: "2026-12-01",
      documents: {
        terms: { url: "https://actos.com.tr/legal/terms", apiUrl: "/legal/terms" },
        privacy: { url: "https://actos.com.tr/legal/privacy", apiUrl: "/legal/privacy" },
        cookies: { url: "https://actos.com.tr/legal/cookies", apiUrl: "/legal/cookies" },
        rules: { url: "https://actos.com.tr/legal/rules", apiUrl: "/legal/rules" },
      },
    });
  });

  it("fetches a legal document with optional lang query param", async () => {
    const capturedLangs: (string | null)[] = [];

    server.use(
      http.get(`${TEST_BASE_URL}/legal/:doc`, ({ request, params }) => {
        const lang = new URL(request.url).searchParams.get("lang");
        capturedLangs.push(lang);

        return HttpResponse.json({
          document: params.doc,
          version: "2026-12-01",
          effective_date: "2026-12-01",
          lang: lang ?? "en",
          url: `https://actos.com.tr/legal/${params.doc}`,
          content: `# ${params.doc} (${lang ?? "en"})`,
        });
      }),
    );

    const enDoc = await client.legal.get("terms", { lang: "en" });
    expect(enDoc).toEqual({
      document: "terms",
      version: "2026-12-01",
      effectiveDate: "2026-12-01",
      lang: "en",
      url: "https://actos.com.tr/legal/terms",
      content: "# terms (en)",
    });

    const defaultDoc = await client.legal.get("privacy");
    expect(defaultDoc.document).toBe("privacy");
    expect(capturedLangs).toEqual(["en", null]);
  });
});
