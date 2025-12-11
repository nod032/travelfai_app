
import "dotenv/config";
import { db } from "./db";
import { cities } from "@shared/schema";
import { count } from "drizzle-orm";

async function check() {
    const result = await db.select({ count: count() }).from(cities);
    console.log("Total cities:", result[0].count);
    process.exit(0);
}
check();
