
import 'dotenv/config';
import { db } from "./db";
import { cachedRecommendations } from "@shared/schema";
import { count } from "drizzle-orm";

async function checkDb() {
    console.log("🔍 Checking Database Connection...");
    try {
        // Basic query to check connection and data existence
        const [result] = await db.select({ count: count() }).from(cachedRecommendations);

        console.log("✅ Database is Connected!");
        console.log(`📊 Total Cached Recommendations: ${result.count}`);

        // Check most recent entry timestamp if any
        if (result.count > 0) {
            const recent = await db.select().from(cachedRecommendations).limit(1);
            console.log(`🕒 Sample Cache Entry ID: ${recent[0].id}`);
        }
    } catch (error) {
        console.error("❌ Database check failed:", error);
        process.exit(1);
    }
}

checkDb();
