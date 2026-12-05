import { GoogleGenAI, Type } from "@google/genai";
import { ActivitySuggestion } from "../src/types";

function getClient() {
  if (!process.env.GEMINI_API_KEY) throw new Error("AI_NOT_CONFIGURED");
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

export async function getVibeSuggestion(groupSize: string, environment: string = "Any", category?: string): Promise<ActivitySuggestion> {
  const prompt = `Suggest a fun ${environment !== "Any" ? environment : ""} activity for ${groupSize} people. ${category ? `The category is ${category}.` : ""} 
  Provide a catchy title, a short description, an illustration prompt for a modern adult-cartoon style, and the category.`;

  const response = await getClient().models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      httpOptions: { timeout: 30000 },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          illustration_prompt: { type: Type.STRING },
          category: { type: Type.STRING },
        },
        required: ["title", "description", "illustration_prompt", "category"],
      },
    },
  });

  const data = JSON.parse(response.text || "{}");
  if (!["title", "description", "illustration_prompt", "category"].every(key => typeof data[key] === "string" && data[key].trim())) {
    throw new Error("INVALID_AI_RESPONSE");
  }
  return data as ActivitySuggestion;
}

