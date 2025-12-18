
import { GoogleGenerativeAI } from "@google/generative-ai";
import { storage } from "./storage";
import { PriceEstimate } from "@shared/schema";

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
async function generateWithRetry(model: any, prompt: string, retries = 2, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      return await model.generateContent(prompt);
    } catch (error: any) {
      const isRateLimit = error.response?.status === 429 || error.status === 429 || error.message?.includes("429") || error.message?.includes("Quota");

      if (isRateLimit) {
        if (i === retries - 1) throw new Error("RATE_LIMIT_EXHAUSTED"); // Custom error to trigger mock

        console.log(`[GenAI] Rate limit hit. Retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
        await new Promise(res => setTimeout(res, delay));
        delay *= 2;
      } else {
        throw error;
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

export async function getCityCostEstimate(city: string): Promise<PriceEstimate> {
  const normalizedCity = city.toLowerCase();

  // 1. Check Cache
  try {
    const cached = await storage.getPriceCache(normalizedCity);
    if (cached) {
      console.log(`[CostEstimate] Cache HIT for ${city}`);
      return cached;
    }
  } catch (err) {
    console.error("[CostEstimate] Cache read error:", err);
  }

  // 2. Cache Miss - Ask AI
  console.log(`[CostEstimate] Cache MISS for ${city}. Asking Gemini...`);

  const prompt = `
    Estimate the average daily travel costs for a budget/simle traveler in ${city} (Europe).
    Provide a JSON object with:
    - "accommodation": Average price for 1 night in a 2-3 star hotel or private room per person (in EUR).
    - "food": Average daily food cost for 3 inexpensive meals (in EUR).
    - "currency": The local currency code (e.g., "EUR", "GBP", "CHF").
    
    Return ONLY valid JSON. No markdown.
    Example: {"accommodation": 60, "food": 35, "currency": "EUR"}
  `;

  try {
    if (!ai) throw new Error("No API Key");

    const model = ai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: { responseMimeType: "application/json" }
    });

    const result = await generateWithRetry(model, prompt);
    const text = result.response.text();
    const data: PriceEstimate = JSON.parse(text);

    // 3. Save to Cache
    await storage.setPriceCache(normalizedCity, data);

    return data;
  } catch (error) {
    console.error(`[CostEstimate] AI failed for ${city}. Using fallback.`, error);
    // Fallback Data
    return {
      accommodation: 80,
      food: 40,
      currency: "EUR"
    };
  }
}

export async function estimateActivityCosts(
  activities: Array<{ id: string; name: string }>,
  city: string
): Promise<Map<string, number>> {
  if (activities.length === 0) return new Map();

  console.log(`[ActivityCost] Asking AI for ${activities.length} activities in ${city}...`);

  const activityListString = activities.map(a => `"${a.name}" (ID: ${a.id})`).join("\n");

  const prompt = `
    Estimate the standard adult entrance fee (price) for the following sightseeing activities in ${city}.
    Return a JSON object where keys are the Activity IDs provided, and values are the price in EUR (integer).
    If free, use 0. If unknown, estimate based on similar attractions.
    
    Activities:
    ${activityListString}
    
    Return ONLY valid JSON. No markdown.
    Example: { "eiffel-tower": 30, "louvre-museum": 22 }
  `;

  try {
    if (!ai) throw new Error("No API Key");

    const model = ai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: { responseMimeType: "application/json" }
    });

    const result = await generateWithRetry(model, prompt);
    const text = result.response.text();
    const priceMap: Record<string, number> = JSON.parse(text);

    const resultMap = new Map<string, number>();
    for (const [id, price] of Object.entries(priceMap)) {
      resultMap.set(id, Number(price));
    }

    return resultMap;
  } catch (error: any) {
    if (error.message === "RATE_LIMIT_EXHAUSTED" || error.message?.includes("429")) {
      console.warn(`[ActivityCost] Rate limit exhausted for ${city}. Returning MOCK prices.`);
      const fallback = new Map<string, number>();
      activities.forEach(a => fallback.set(a.id, Math.floor(Math.random() * 20) + 10)); // Random 10-30
      return fallback;
    }
    console.error(`[ActivityCost] AI failed for ${city}. Using random fallbacks.`, error);
    // Fallback: Random prices 10-25 EUR
    const fallback = new Map<string, number>();
    activities.forEach(a => fallback.set(a.id, Math.floor(Math.random() * 15) + 10));
    return fallback;
  }
}
