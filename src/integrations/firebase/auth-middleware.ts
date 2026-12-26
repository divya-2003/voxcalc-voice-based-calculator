import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import firebaseConfig from "../../../firebase-applet-config.json";

type LookupResponse = {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
};

export const requireFirebaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    const authHeader = request?.headers?.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new Error("Please sign in to read finance screenshots.");
    }

    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken || idToken.split(".").length !== 3) {
      throw new Error("Your sign-in session is invalid. Please sign in again.");
    }

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!response.ok) {
      throw new Error("Your sign-in session has expired. Please sign in again.");
    }

    const payload = (await response.json()) as LookupResponse;
    const user = payload.users?.[0];
    if (!user?.localId) {
      throw new Error("Unauthorized: No user found for this token.");
    }

    return next({
      context: {
        userId: user.localId,
        email: user.email ?? null,
        emailVerified: Boolean(user.emailVerified),
      },
    });
  },
);
