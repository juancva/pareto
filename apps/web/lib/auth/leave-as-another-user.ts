import { useSyncExternalStore } from "react";
import { AppError } from "@repo/db/errors";

let isLeaving = false;
const listeners = new Set<() => void>();

function setLeaving(next: boolean): void {
  isLeaving = next;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export const isLeavingAsAnotherUser = () => isLeaving;

export const useIsLeavingAsAnotherUser = () =>
  useSyncExternalStore(subscribe, isLeavingAsAnotherUser, () => false);

function pageHasUnsavedChanges(): boolean {
  return !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
}

export async function leaveAsAnotherUser(
  changeUser: () => Promise<void>,
  address: string,
): Promise<void> {
  if (pageHasUnsavedChanges()) throw new AppError("unsaved_changes");
  setLeaving(true);
  try {
    await changeUser();
  } catch (error) {
    setLeaving(false);
    throw error;
  }
  window.location.assign(address);
}
