
import 'dotenv/config';
import { db } from "./db";
import { cities } from "@shared/schema";
import { eq } from "drizzle-orm";

const imageUpdates = [
    { name: 'Paris', imageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80' },
    { name: 'Kutaisi', imageUrl: 'https://images.unsplash.com/photo-1565008576549-57569a49371d?auto=format&fit=crop&w=800&q=80' },
    { name: 'London', imageUrl: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=800&q=80' },
    { name: 'Amsterdam', imageUrl: 'https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&w=800&q=80' },
    { name: 'Prague', imageUrl: 'https://images.unsplash.com/photo-1541849546-216549ae216d?auto=format&fit=crop&w=800&q=80' },
    { name: 'Barcelona', imageUrl: 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?auto=format&fit=crop&w=800&q=80' },
];

async function seedImages() {
    console.log("🌱 Seeding city images...");
    for (const update of imageUpdates) {
        try {
            // Update the city if it exists
            const result = await db.update(cities)
                .set({ imageUrl: update.imageUrl })
                .where(eq(cities.name, update.name))
                .returning();

            if (result.length > 0) {
                console.log(`✅ Updated ${update.name}`);
            } else {
                console.log(`⚠️ City ${update.name} not found in DB`);
            }
        } catch (err) {
            console.error(`❌ Failed to update ${update.name}:`, err);
        }
    }
    process.exit(0);
}

seedImages();
