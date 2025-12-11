
import 'dotenv/config';
import { db } from "./db";
import { cities } from "@shared/schema";
import { count } from "drizzle-orm";

async function checkCities() {
    try {
        const [result] = await db.select({ count: count() }).from(cities);
        console.log(`Checking cities table... Found ${result.count} cities.`);
        if (result.count > 0) {
            const sample = await db.select().from(cities).limit(3);
            console.log("Sample cities:", JSON.stringify(sample, null, 2));
        }
    } catch (error) {
        console.error("Failed to check cities:", error);
    }
}

checkCities();
