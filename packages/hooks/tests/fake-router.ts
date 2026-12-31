import { vi } from "vitest";

export const refreshPage = vi.fn();
const router = { refresh: refreshPage };

export const useRouter = () => router;
