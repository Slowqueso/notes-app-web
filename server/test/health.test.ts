import { describe, expect, it } from "vitest";

const baseUrl = () => process.env.TEST_BASE_URL!;

describe("GET /api/health", () => {
  it("reports database connectivity over HTTP", async () => {
    const res = await fetch(`${baseUrl()}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", database: "up" });
  });
});
