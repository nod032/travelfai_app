// server/genai.ts

import { GoogleGenerativeAI } from "@google/generative-ai";

const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY as string);

export interface CityRecommendation {
  cityName: string;
  recommendations: string;
  highlights: string[];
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
    const response = await ai.getGenerativeModel({ model: "gemini-2.5-flash" }).generateContent(prompt);

    let text = response.response.text() ?? "{}";

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      text = jsonMatch[0];
    }

    const recommendation: CityRecommendation = JSON.parse(text);
    return recommendation;

  } catch (error) {
    console.warn("⚠️ Gemini API failed or rate-limited. Falling back to mock data.", error);
    return getMockCityRecommendations(cityName);
  }
}

function getMockCityRecommendations(cityName: string): CityRecommendation {
  return {
    cityName: cityName,
    recommendations: `(Offline Mode) We couldn't reach our AI travel guides right now, but ${cityName} is a fantastic destination! \n\nTypically, travelers love exploring the historic architecture, vibrant food scene, and local culture. \n\nWe recommend visiting the most popular landmarks and trying the local signature dishes. The AI guide will be back online shortly to give you specific hidden gems!`,
    highlights: ["Historic City Center", "Popular Local Market", "Scenic Viewpoint", "National Museum", "City Park"]
  };
}
