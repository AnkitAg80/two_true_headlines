import type { ApiClient } from "../types";

export async function createClient(): Promise<ApiClient> {
  if (import.meta.env.VITE_API === "live") {
    const live = await import("./live");
    return live.createLiveClient();
  }
  const mock = await import("../mock/world");
  return mock.createMockWorld().client;
}
