
import { db } from "./db";
import { cities } from "@shared/schema";
import { sql } from "drizzle-orm";

async function checkDuplicates() {
    console.log("Checking for duplicate cities...");
    const result = await db.execute(sql`
    SELECT name, COUNT(*) as count, ARRAY_AGG(id) as ids, ARRAY_AGG(image_url) as images
    FROM cities
    GROUP BY name
    HAVING COUNT(*) > 1
  `);

    console.log("Duplicate Cities:", result.rows);

    console.log("Checking for cities with missing images...");
    const missingImages = await db.select().from(cities).execute();
    const missing = missingImages.filter(c => !c.imageUrl || c.imageUrl.trim() === "");
    console.log("Cities with missing/empty images:", missing.map(c => ({ id: c.id, name: c.name, imageUrl: c.imageUrl })));

    process.exit(0);
}

checkDuplicates().catch(console.error);
