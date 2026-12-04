import { describe, expect, it } from "vitest";
import { Access } from "./permissions";

describe("Access", () => {
  it("treats * as every permission everywhere", () => {
    const a = new Access([{ permission: "*", departmentId: null }]);
    expect(a.isSuperAdmin).toBe(true);
    expect(a.can("finance.read")).toBe(true);
    expect(a.can("projects.write", "dept-1")).toBe(true);
  });

  it("scopes department grants to that department", () => {
    const a = new Access([{ permission: "projects.read", departmentId: "creative" }]);
    expect(a.can("projects.read")).toBe(false);
    expect(a.can("projects.read", "creative")).toBe(true);
    expect(a.can("projects.read", "marketing")).toBe(false);
    expect(a.canAnywhere("projects.read")).toBe(true);
  });

  it("company-wide grants apply in every department", () => {
    const a = new Access([{ permission: "wiki.read", departmentId: null }]);
    expect(a.can("wiki.read", "marketing")).toBe(true);
    expect(a.canAny(["finance.read", "wiki.read"])).toBe(true);
    expect(a.canAny(["finance.read"])).toBe(false);
  });
});
