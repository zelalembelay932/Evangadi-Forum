// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();

vi.mock("../core/api.client.js", () => ({
  apiClient: { post },
}));

const { authService } = await import("./auth.service.js");

describe("Google authentication service", () => {
  beforeEach(() => {
    post.mockReset();
    localStorage.clear();
  });

  it("stores the application JWT and user returned by Google login", async () => {
    post.mockResolvedValue({
      data: {
        user: {
          id: 42,
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.com",
        },
        token: "application-jwt",
      },
    });

    const result = await authService.loginWithGoogle("google-id-token");

    expect(post).toHaveBeenCalledWith("/api/auth/google", {
      credential: "google-id-token",
    });
    expect(localStorage.getItem("token")).toBe("application-jwt");
    expect(JSON.parse(localStorage.getItem("user")).email).toBe(
      "ada@example.com",
    );
    expect(result.token).toBe("application-jwt");
  });

  it("returns a useful error for a failed Google login", async () => {
    post.mockRejectedValue({
      response: {
        status: 401,
        data: { msg: "The Google credential is invalid or expired." },
      },
    });

    await expect(
      authService.loginWithGoogle("invalid-token"),
    ).rejects.toThrow("The Google credential is invalid or expired.");
  });
});
