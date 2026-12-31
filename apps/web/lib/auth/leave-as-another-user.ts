import { useSyncExternalStore } from "react";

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

export async function leaveAsAnotherUser(
  changeUser: () => Promise<void>,
  address: string,
): Promise<void> {
  setLeaving(true);
  try {
    await changeUser();
  } catch (error) {
    setLeaving(false);
    throw error;
  }
  window.location.assign(address);
}
