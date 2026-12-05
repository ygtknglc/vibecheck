import type { ActivitySuggestion, Venue } from "../types";

async function requestAI<T>(endpoint: string, body: object): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(`/api/ai/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "İstek tamamlanamadı.");
    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Öneri oluşturma süresi doldu. Lütfen tekrar deneyin.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function getVibeSuggestion(groupSize: string, environment = "Any", category?: string): Promise<ActivitySuggestion> {
  return requestAI("suggestion", { groupSize, environment, category });
}

export function getVenuesForActivity(activity: string, city: string): Promise<Venue[]> {
  return requestAI("venues", { activity, city });
}
