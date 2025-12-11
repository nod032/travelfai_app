
import 'dotenv/config';
import { db } from "./db";
import { sql } from "drizzle-orm";

async function checkSchema() {
    console.log("🔍 Checking 'trips' table schema...");
    try {
        const result = await db.execute(sql`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'trips';
        `);
        console.log("Columns found:", result.rows.map((r: any) => r.column_name).join(", "));

        const hasName = result.rows.some((r: any) => r.column_name === 'name');
        const hasUpdatedAt = result.rows.some((r: any) => r.column_name === 'updated_at'); // Postgres usually uses snake_case for column names if defined as such in Drizzle, let's verify.

        if (hasName && hasUpdatedAt) {
            console.log("✅ Schema is UP TO DATE (contains 'name' and 'updated_at').");
        } else {
            console.log("❌ Schema is OUTDATED (missing columns).");
        }

    } catch (error) {
        console.error("❌ Failed to check schema:", error);
    }
    process.exit(0);
}

checkSchema();
