import { describe, expect, it, vi } from "vitest";
import { getDatabaseStatus } from "../../src/database/client";

const valid = { path: "C:/data/gtoadvisor.db", schemaVersion: 1, integrityOk: true };

describe("getDatabaseStatus", () => {
  it("asks the backend for the status and returns it", async () => {
    const invoke = vi.fn().mockResolvedValue(valid);
    await expect(getDatabaseStatus(invoke)).resolves.toEqual(valid);
    expect(invoke).toHaveBeenCalledWith("database_status");
  });

  it.each([
    null,
    {},
    { ...valid, schemaVersion: "1" },
    { ...valid, integrityOk: undefined },
    { ...valid, path: 3 },
  ])("rejects a malformed payload %j", async (payload) => {
    await expect(getDatabaseStatus(vi.fn().mockResolvedValue(payload))).rejects.toThrow(
      "Invalid database status",
    );
  });
});
