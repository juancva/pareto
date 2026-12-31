import { brand } from "../brand.ts";

export async function withAppName<T>(name: string, run: () => Promise<T>): Promise<T> {
  const { appName } = brand;
  brand.appName = name;
  try {
    return await run();
  } finally {
    brand.appName = appName;
  }
}
