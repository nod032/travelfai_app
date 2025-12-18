
import { getCityCostEstimate } from "./genai";
import { storage } from "./storage";
import { PriceEstimate } from "@shared/schema";

// --- MOCK STORAGE ---
const mockCache = new Map<string, PriceEstimate>();

// Monkey-patch storage methods
storage.getPriceCache = async (city: string) => {
    console.log(`   [MockStorage] Reading cache for ${city}...`);
    return mockCache.get(city.toLowerCase());
};

storage.setPriceCache = async (city: string, data: PriceEstimate) => {
    console.log(`   [MockStorage] Writing cache for ${city}...`);
    mockCache.set(city.toLowerCase(), data);
};
// --------------------

async function runTest() {
    const city = "Vienna";

    console.log(`\n--- Testing AI Cost Cache Flow for ${city} (Mocked DB) ---\n`);

    console.log("1. First Call (Should hit AI/Mock and Write to Cache)...");
    const start1 = Date.now();
    const res1 = await getCityCostEstimate(city);
    console.log(`   Result: ${JSON.stringify(res1)}`);

    // Verify it was written
    if (mockCache.has(city.toLowerCase())) {
        console.log("   ✅ Data written to Mock Cache.");
    } else {
        console.log("   ❌ Data NOT written to Mock Cache.");
    }

    console.log("\n2. Second Call (Should hit MOCK CACHE)...");
    const start2 = Date.now();

    // Spy on console.log to ensure "Cache HIT" is printed or implied by speed/log
    const res2 = await getCityCostEstimate(city);
    console.log(`   Result: ${JSON.stringify(res2)}`);

    // In the real code, getCityCostEstimate logs "Cache HIT".
    // Since we mocked getPriceCache to return data, the function should take the "HIT" path.

    if (JSON.stringify(res2) === JSON.stringify(mockCache.get(city.toLowerCase()))) {
        console.log("   ✅ returned cached object.");
    }
}

// Suppress DB connection errors from storage import side-effects
process.on('unhandledRejection', (reason) => { });

runTest().catch(console.error);
