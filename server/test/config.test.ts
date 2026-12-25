import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  PASSWORD_HASH: "scrypt:aa:bb",
  SESSION_SECRET: "x".repeat(32),
};

describe("loadConfig", () => {
  it("loads a complete environment", () => {
    const config = loadConfig(valid);
    expect(config.databaseUrl).toBe(valid.DATABASE_URL);
    expect(config.port).toBe(3000);
  });

  it("trusts proxy headers only when TRUST_PROXY=true", () => {
    expect(loadConfig(valid).trustProxy).toBe(false);
    expect(loadConfig({ ...valid, TRUST_PROXY: "true" }).trustProxy).toBe(true);
    expect(loadConfig({ ...valid, TRUST_PROXY: "yes" }).trustProxy).toBe(false);
  });

  it("names every missing required variable in one error", () => {
    expect(() => loadConfig({})).toThrowError(/DATABASE_URL[\s\S]*PASSWORD_HASH[\s\S]*SESSION_SECRET/);
  });

  it("treats blank values as missing", () => {
    expect(() => loadConfig({ ...valid, PASSWORD_HASH: "" })).toThrowError(/PASSWORD_HASH/);
  });

  it("rejects a short session secret", () => {
    expect(() => loadConfig({ ...valid, SESSION_SECRET: "short" })).toThrowError(/SESSION_SECRET.*32/);
  });
});
