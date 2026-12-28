import "@testing-library/jest-dom";
import { vi } from "vitest";

vi.mock("next/navigation", () => import("./__tests__/fake-router"));
