// server/genai.ts

import { GoogleGenerativeAI } from "@google/generative-ai";

// server/genai.ts

// Safe initialization
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("⚠️ GEMINI_API_KEY is missing in .env. AI features will use mock data.");
}
const ai = apiKey ? new GoogleGenerativeAI(apiKey) : null;

export interface CityRecommendation {
  cityName: string;
  recommendations: string;
  highlights: string[];
}

// Helper for Exponential Backoff
async function generateWithRetry(model: any, prompt: string, retries = 3, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      return await model.generateContent(prompt);
    } catch (error: any) {
      const isRateLimit = error.response?.status === 429 || error.status === 429 || error.message?.includes("429") || error.message?.includes("Quota");

      if (isRateLimit) {
        if (i === retries - 1) throw error; // Fail if last attempt

        console.log(`[GenAI] Rate limit hit. Retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
        await new Promise(res => setTimeout(res, delay));
        delay *= 2; // Exponential backoff
      } else {
        throw error; // Fail immediately for other errors
      }
    }
  }
}

export async function getCityRecommendations(
  cityName: string,
  userInterests: string[],
  budget: number,
  duration: number
): Promise<CityRecommendation> {
  const prompt = `
You are a witty and insightful travel assistant. The user is visiting ${cityName} for ${duration} days
with a budget of €${budget} and interests in ${userInterests.join(", ")}.

Generate a travel recommendation object for them. Your response MUST be a single, valid JSON object with the following keys:
- "cityName": a string with the correct capitalization for the city name.
- "recommendations": a single paragraph (4-5 sentences) of engaging recommendations based on the user's interests.
- "highlights": a JSON array of 3 to 5 short, catchy string keywords or phrases for key attractions (e.g., ["Iconic Landmarks", "Culinary Delights", "Art & History"]).

Do not include any text, markdown, or formatting outside of the single JSON object.
`;

  try {
    if (!ai) {
      throw new Error("GEMINI_API_KEY not configured");
    }
    const model = ai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: { responseMimeType: "application/json" }
    });

    const response = await generateWithRetry(model, prompt);
    const text = response.response.text();

    const recommendation: CityRecommendation = JSON.parse(text);
    return recommendation;

  } catch (error) {
    console.warn("⚠️ Gemini API failed or rate-limited. Falling back to mock data.", error);
    return getMockCityRecommendations(cityName);
  }
}

function getMockCityRecommendations(cityName: string): CityRecommendation {
  const capitalizedCity = cityName.charAt(0).toUpperCase() + cityName.slice(1);
  return {
    cityName: capitalizedCity,
    recommendations: `While exploring ${capitalizedCity}, you simply must wander through the historic downtown district. It is the perfect place to soak in the local culture and architecture. For a true taste of the city, ask a local for the best spot to get coffee—it's often the hidden highlight of the trip! This recommendation is generated in offline mode to ensure you get travel tips even when our AI brain is busy.`,
    highlights: [
      `Best View of ${capitalizedCity}`,
      "Historic Old Town",
      "Local Food Market",
      "City Central Park",
      "Cultural Museum"
    ]
  };
}
