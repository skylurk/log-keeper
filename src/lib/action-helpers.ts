import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getCurrentUser } from "./session";
import { firstError } from "./validation";
import type { ActionResult, AppUser } from "./types";

/** An error whose message is safe to show to the person using the app. */
export class ActionError extends Error {}

export async function currentActor(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) throw new ActionError("Your session has ended. Sign in again.");
  return user;
}

export async function adminActor(): Promise<AppUser> {
  const user = await currentActor();
  if (user.role !== "admin") throw new ActionError("Only an administrator can do that.");
  return user;
}

const AUTH_MESSAGES: Record<string, string> = {
  "auth/email-already-exists": "An account with that email address already exists.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-password": "Use a password of at least 8 characters.",
  "auth/user-not-found": "That account no longer exists.",
};

/** Runs a mutation, refreshes rendered data, and turns expected failures into a message. */
export async function run<T>(mutation: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await mutation();
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ActionError) return { ok: false, error: error.message };
    if (error instanceof ZodError) return { ok: false, error: firstError(error) };
    const message = AUTH_MESSAGES[(error as { code?: string }).code ?? ""];
    if (message) return { ok: false, error: message };
    console.error(error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
