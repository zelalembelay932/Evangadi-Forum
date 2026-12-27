// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, Fragment } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const authMock = vi.hoisted(() => ({
  register: vi.fn(),
  login: vi.fn(),
  loginWithGoogle: vi.fn(),
}));

vi.mock("../../contexts/AuthContext.jsx", () => ({
  useAuth: () => authMock,
}));

import Auth from "./Auth.jsx";

function CurrentPath() {
  const location = useLocation();
  return createElement(
    "span",
    { "data-testid": "current-path" },
    location.pathname,
  );
}

function renderAuth() {
  return render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/auth"] },
      createElement(
        Routes,
        null,
        createElement(Route, {
          path: "*",
          element: createElement(
            Fragment,
            null,
            createElement(Auth),
            createElement(CurrentPath),
          ),
        }),
      ),
    ),
  );
}

describe("Google button across auth modes", () => {
  const renderButton = vi.fn();
  const initialize = vi.fn();

  beforeEach(() => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "test-google-client-id");
    window.google = {
      accounts: {
        id: {
          initialize,
          renderButton,
        },
      },
    };
    initialize.mockReset();
    renderButton.mockReset();
    authMock.loginWithGoogle.mockReset();
  });

  afterEach(() => {
    cleanup();
    delete window.google;
    vi.unstubAllEnvs();
  });

  it("renders the GIS button in registration and sign-in modes after switching", async () => {
    renderAuth();

    await waitFor(() => {
      expect(renderButton).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({ text: "signin_with" }),
      );
    });
    expect(initialize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Continue with Google")).not.toBeNull();
      expect(renderButton).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({ text: "continue_with" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Sign in with Google")).not.toBeNull();
      expect(
        renderButton.mock.calls.filter(
          ([, options]) => options.text === "signin_with",
        ).length,
      ).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    await waitFor(() => {
      expect(
        renderButton.mock.calls.filter(
          ([, options]) => options.text === "continue_with",
        ).length,
      ).toBeGreaterThanOrEqual(2);
    });
    expect(initialize).toHaveBeenCalledTimes(1);
  });

  it("passes the fresh callback credential through auth and redirects to dashboard", async () => {
    authMock.loginWithGoogle.mockResolvedValue({ success: true });
    renderAuth();

    await waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
    const callback = initialize.mock.calls[0][0].callback;

    await act(async () => {
      await callback({ credential: "fresh-google-id-token" });
    });

    expect(authMock.loginWithGoogle).toHaveBeenCalledWith(
      "fresh-google-id-token",
    );
    expect(screen.getByTestId("current-path").textContent).toBe("/dashboard");
  });

  it("shows a verification error and prevents repeated callback requests", async () => {
    let finishLogin;
    authMock.loginWithGoogle.mockImplementation(
      () =>
        new Promise(resolve => {
          finishLogin = resolve;
        }),
    );
    renderAuth();

    await waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
    const callback = initialize.mock.calls[0][0].callback;
    let firstRequest;

    await act(async () => {
      firstRequest = callback({ credential: "fresh-google-id-token" });
      await Promise.resolve();
    });
    await act(async () => {
      await callback({ credential: "another-google-id-token" });
    });

    expect(authMock.loginWithGoogle).toHaveBeenCalledTimes(1);
    await act(async () => {
      finishLogin();
      await firstRequest;
    });

    authMock.loginWithGoogle.mockRejectedValue(
      new Error(
        "Google token audience does not match the backend Client ID. Configure the same Web Client ID in frontend and backend.",
      ),
    );
    await act(async () => {
      await callback({ credential: "fresh-google-id-token" });
    });

    expect(
      screen.getByText(/Google token audience does not match/),
    ).not.toBeNull();
  });
});
