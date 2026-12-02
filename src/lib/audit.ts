import "server-only";
import { FieldValue, type WriteBatch, type Transaction } from "firebase-admin/firestore";
import { db } from "./firebase-admin";
import type { AppUser, LogCategory } from "./types";

export type LogInput = {
  actor: AppUser;
  category: LogCategory;
  /** Machine-readable name such as `form.update`. */
  action: string;
  summary: string;
  changes?: string[];
  targetId?: string;
  officeId?: string | null;
  officeName?: string | null;
};

function entry(input: LogInput) {
  return {
    at: FieldValue.serverTimestamp(),
    category: input.category,
    action: input.action,
    summary: input.summary,
    changes: input.changes ?? [],
    targetId: input.targetId ?? null,
    officeId: input.officeId ?? null,
    officeName: input.officeName ?? null,
    actor: {
      uid: input.actor.uid,
      name: input.actor.name,
      email: input.actor.email,
      role: input.actor.role,
    },
  };
}

/**
 * Records an activity log entry. Pass the batch or transaction that performs the change so the
 * change and its log entry are committed together.
 */
export function writeLog(input: LogInput, writer: WriteBatch | Transaction): void;
export function writeLog(input: LogInput): Promise<void>;
export function writeLog(input: LogInput, writer?: WriteBatch | Transaction): void | Promise<void> {
  const ref = db().collection("logs").doc();
  if (writer) {
    (writer as WriteBatch).set(ref, entry(input));
    return;
  }
  return ref.set(entry(input)).then(() => undefined);
}
