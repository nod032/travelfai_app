
import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "fs/promises";
import path from "path";

// Initialize Gemini Client (Safe Reuse pattern)
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// Simple in-memory cache for JSON data to avoid disk I/O on every chat message
const jsonCache = new Map<string, any>();

async function loadJsonFile(filename: string) {
    if (jsonCache.has(filename)) {
        return jsonCache.get(filename);
    }

    try {
        const filePath = path.resolve(process.cwd(), "client", "public", "data", filename);
        const fileContent = await fs.readFile(filePath, "utf-8");
        const data = JSON.parse(fileContent);
        jsonCache.set(filename, data);
        return data;
    } catch (error) {
        console.warn(`[RAG] Failed to load ${filename}:`, error);
        return null;
    }
}

export interface ChatRequest {
    message: string;
    cities: string[];
    history?: { role: "user" | "model"; parts: string }[];
}

export async function getChatResponse(req: ChatRequest): Promise<string> {
    const { message, cities, history = [] } = req;

    if (!ai) {
        return JSON.stringify({ text: "I'm sorry, my AI brain is currently offline (API Key missing). Please check the server configuration." });
    }

    try {
        // 1. Retrieve Context for ALL cities (The "R" in RAG)
        const validCities = cities.filter(c => c && typeof c === 'string');
        const cityContexts = await Promise.all(
            validCities.map(async (city) => {
                const pois = await loadJsonFile(`pois_${city.toLowerCase()}.json`);
                return {
                    city,
                    pois: pois ? pois.map((p: any) => ({ name: p.name, category: p.category })) : []
                };
            })
        );

        const transport = await loadJsonFile("transportOptions.json");

        // 2. Augment Prompt (The "A" in RAG)
        const contextData = {
            trip_cities: cities,
            city_details: cityContexts,
            transport_info: transport ? "Available" : "Not available"
        };

        const systemInstruction = `
You are the official "Travel Buddy" for a multi-city travel app.
The user is visiting these cities: ${cities.join(", ")}.

GOAL: Help users plan their trip.

CRITICAL INSTRUCTIONS:
1. **Ambiguity Detection**: If the user asks a question like "Where can I eat?" or "What should I see?" WITHOUT specifying a city, you MUST ask for clarification.
2. **Context Resolution**: If the user responds with just a CITY NAME (e.g., "London"), assume they are answering your previous clarification question. You MUST answer the ORIGINAL question for that specific city.
3. **Structured Output**: You MUST respond with a valid JSON object.
   - If the user's intent is ambiguous (applies to multiple cities), set "showCitySelector": true.
   - Otherwise, set "showCitySelector": false.
   - Put your conversational response in the "text" field.

FORMAT:
{
  "text": "Your helpful response here...",
  "showCitySelector": boolean
}

CONTEXT DATA:
${JSON.stringify(contextData, null, 2)}

GUIDELINES:
- Use the provided LOCAL DATA to make specific recommendations.
- Keep answers concise (under 4 sentences).
- If asking for clarification, be polite.
`;

        // 3. Generate (The "G" in RAG)
        const model = ai.getGenerativeModel({
            model: "gemini-2.5-flash",
            systemInstruction: systemInstruction,
            generationConfig: { responseMimeType: "application/json" }
        });

        const chat = model.startChat({
            history: history.map(h => ({
                role: h.role,
                parts: [{ text: h.parts }]
            }))
        });

        // Retry logic for Rate Limiting (429)
        // Reduced delay to prevent client timeouts (1s -> 2s -> 4s = 7s max wait)
        const sendMessageWithRetry = async (text: string, retries = 3, delay = 1000): Promise<string> => {
            try {
                const result = await chat.sendMessage(text);
                return result.response.text();
            } catch (error: any) {
                if (retries > 0 && (error.message?.includes("429") || error.message?.includes("Quota"))) {
                    console.log(`[RAG] Rate limit hit. Retrying in ${delay}ms... (${retries} retries left)`);
                    await new Promise(res => setTimeout(res, delay));
                    return sendMessageWithRetry(text, retries - 1, delay * 2);
                }
                throw error;
            }
        };

        return await sendMessageWithRetry(message);

    } catch (error: any) {
        console.error("[RAG] Error generating response:", error);

        if (error.message?.includes("429") || error.message?.includes("Quota")) {
            return JSON.stringify({
                text: "My brain is a bit tired (Rate Limit Reached). Please wait a moment or try selecting a specific city below!",
                showCitySelector: true
            });
        }

        // Smart Fallback (Offline Mode)
        const offlineResponse = generateOfflineResponse(message, req.cities);
        if (offlineResponse) {
            return JSON.stringify(offlineResponse);
        }

        return JSON.stringify({
            text: `I'm having a bit of trouble connecting to my travel knowledge base right now. Error: ${error.message}`,
            showCitySelector: false
        });
    }
}

function generateOfflineResponse(message: string, cities: string[]): { text: string; showCitySelector: boolean } | null {
    const lowerMsg = message.toLowerCase();

    // 1. Check if user is asking about a specific city in the list
    const mentionedCity = cities.find(c => lowerMsg.includes(c.toLowerCase()));

    if (mentionedCity) {
        if (lowerMsg.includes("food") || lowerMsg.includes("eat") || lowerMsg.includes("restaurant")) {
            return {
                text: `(Offline Mode) I can't reach the live AI right now, but for food in ${mentionedCity}, you definitely should check out the local market or the city center!`,
                showCitySelector: false
            };
        }
        if (lowerMsg.includes("nightlife") || lowerMsg.includes("bar") || lowerMsg.includes("club")) {
            return {
                text: `(Offline Mode) For nightlife in ${mentionedCity}, the trendy downtown districts are usually the place to be!`,
                showCitySelector: false
            };
        }
        return {
            text: `(Offline Mode) ${mentionedCity} is great! I can't give specific details right now, but I recommend exploring the historic center.`,
            showCitySelector: false
        };
    }

    // 2. If no city mentioned, but asking "which city" or generic questions -> Force Selector
    if (lowerMsg.includes("which") || lowerMsg.includes("best") || lowerMsg.includes("where")) {
        return {
            text: "(Offline Mode) I can't compare them right now, but I can tell you about each one. Which city are you interested in?",
            showCitySelector: true
        };
    }

    return null;
}
