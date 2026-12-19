import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  api: {
    delete: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("./client", () => ({
  api: mocks.api,
  pick: () => (response) => response.data?.data?.permissions,
  unwrap: (response) => response.data?.data,
}));

import { adminApi } from "./admin.api";

describe("adminApi permission mutations", () => {
  beforeEach(() => {
    mocks.api.post.mockReset().mockResolvedValue({
      data: { data: { updated: true } },
    });
    mocks.api.delete.mockReset().mockResolvedValue({
      data: { data: { revoked: true } },
    });
  });

  it("sends the object-shaped grant variables to the API", async () => {
    await adminApi.grant({
      userId: "00000000-0000-0000-0000-000000000001",
      permissionCode: "orders.manage",
      canGrant: true,
    });

    expect(mocks.api.post).toHaveBeenCalledWith(
      "/admin/admins/00000000-0000-0000-0000-000000000001/permissions",
      { permissionCode: "orders.manage", canGrant: true }
    );
  });

  it("sends the object-shaped revoke variables to the API", async () => {
    await adminApi.revoke({
      userId: "00000000-0000-0000-0000-000000000001",
      code: "orders.manage",
    });

    expect(mocks.api.delete).toHaveBeenCalledWith(
      "/admin/admins/00000000-0000-0000-0000-000000000001/permissions/orders.manage"
    );
  });
});
