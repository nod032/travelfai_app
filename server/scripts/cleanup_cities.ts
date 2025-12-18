
import "dotenv/config";
import { db } from "../db";
import { cities, cityInterests, transportSchedules } from "@shared/schema";
import { eq, sql, inArray } from "drizzle-orm";

const cityData = [
    { name: "Paris", country: "France", imageUrl: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80" },
    { name: "London", country: "United Kingdom", imageUrl: "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=800&q=80" },
    { name: "Rome", country: "Italy", imageUrl: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=800&q=80" },
    { name: "Barcelona", country: "Spain", imageUrl: "https://images.unsplash.com/photo-1539037116277-4db20889f2d4?auto=format&fit=crop&w=800&q=80" },
    { name: "Amsterdam", country: "Netherlands", imageUrl: "https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&w=800&q=80" },
    { name: "Prague", country: "Czech Republic", imageUrl: "https://images.unsplash.com/photo-1541849546-216549ae216d?auto=format&fit=crop&w=800&q=80" },
    { name: "Vienna", country: "Austria", imageUrl: "https://images.unsplash.com/photo-1516550893723-1cd67a3af9e5?auto=format&fit=crop&w=800&q=80" },
    { name: "Berlin", country: "Germany", imageUrl: "https://images.unsplash.com/photo-1560969184-10fe8719e047?auto=format&fit=crop&w=800&q=80" },
    { name: "Stockholm", country: "Sweden", imageUrl: "https://images.unsplash.com/photo-1509356843151-3e7d96241e11?auto=format&fit=crop&w=800&q=80" },
    { name: "Budapest", country: "Hungary", imageUrl: "https://images.unsplash.com/photo-1565426873118-a1fb8da70f9e?auto=format&fit=crop&w=800&q=80" },
    { name: "Dublin", country: "Ireland", imageUrl: "https://images.unsplash.com/photo-1546252136-1c2514194098?auto=format&fit=crop&w=800&q=80" },
    { name: "Florence", country: "Italy", imageUrl: "https://images.unsplash.com/photo-1533633354460-a78b543db229?auto=format&fit=crop&w=800&q=80" },
    { name: "Zurich", country: "Switzerland", imageUrl: "https://images.unsplash.com/photo-1515488764276-beab7607c1e6?auto=format&fit=crop&w=800&q=80" },
    { name: "Copenhagen", country: "Denmark", imageUrl: "https://images.unsplash.com/photo-1513622470522-26c3c8a854bc?auto=format&fit=crop&w=800&q=80" },
    { name: "Brussels", country: "Belgium", imageUrl: "https://images.unsplash.com/photo-1559416568-18e0018306df?auto=format&fit=crop&w=800&q=80" },
    { name: "Lisbon", country: "Portugal", imageUrl: "https://images.unsplash.com/photo-1542314831-068cd1dbfe20?auto=format&fit=crop&w=800&q=80" },
    { name: "Edinburgh", country: "Scotland", imageUrl: "https://images.unsplash.com/photo-1546244199-6e11894d8050?auto=format&fit=crop&w=800&q=80" },
    { name: "Munich", country: "Germany", imageUrl: "https://images.unsplash.com/photo-1595867865331-b8830113c411?auto=format&fit=crop&w=800&q=80" },
    { name: "Milan", country: "Italy", imageUrl: "https://images.unsplash.com/photo-1581452176472-358043642398?auto=format&fit=crop&w=800&q=80" },
    { name: "Lyon", country: "France", imageUrl: "https://images.unsplash.com/photo-1629124466245-c8b4172f3e09?auto=format&fit=crop&w=800&q=80" },
    { name: "Madrid", country: "Spain", imageUrl: "https://images.unsplash.com/photo-1539037116277-4db20889f2d4?auto=format&fit=crop&w=800&q=80" },
    { name: "Istanbul", country: "Turkey", imageUrl: "https://images.unsplash.com/photo-1524231757912-21f4fe4a7260?auto=format&fit=crop&w=800&q=80" },
    { name: "Kutaisi", country: "Georgia", imageUrl: "https://images.unsplash.com/photo-1565008576549-57569a49371d?auto=format&fit=crop&w=800&q=80" },
    { name: "Athens", country: "Greece", imageUrl: "https://images.unsplash.com/photo-1603565816030-6b389eeb23cb?auto=format&fit=crop&w=800&q=80" },
    { name: "Oslo", country: "Norway", imageUrl: "https://images.unsplash.com/photo-1520182697858-294b59521360?auto=format&fit=crop&w=800&q=80" },
    { name: "Helsinki", country: "Finland", imageUrl: "https://images.unsplash.com/photo-1538332576228-eb5b4c4de6f5?auto=format&fit=crop&w=800&q=80" },
    { name: "Warsaw", country: "Poland", imageUrl: "https://images.unsplash.com/photo-1519197924294-8ba991629f1b?auto=format&fit=crop&w=800&q=80" },
    { name: "Reykjavik", country: "Iceland", imageUrl: "https://images.unsplash.com/photo-1476610182048-b716b8518aae?auto=format&fit=crop&w=800&q=80" },
    { name: "Dubrovnik", country: "Croatia", imageUrl: "https://images.unsplash.com/photo-1555990538-dca8be468624?auto=format&fit=crop&w=800&q=80" },
    { name: "Krakow", country: "Poland", imageUrl: "https://images.unsplash.com/photo-1579895123996-511bb740e6c8?auto=format&fit=crop&w=800&q=80" }
];

async function cleanup() {
    console.log("Starting cleanup...");

    try {
        // 1. Find duplicates
        const allCities = await db.select().from(cities);
        const cityMap = new Map<string, typeof cities.$inferSelect[]>();

        allCities.forEach(c => {
            const list = cityMap.get(c.name) || [];
            list.push(c);
            cityMap.set(c.name, list);
        });

        for (const [name, list] of cityMap.entries()) {
            if (list.length > 1) {
                console.log(`Found duplicate for ${name}: ${list.length} records`);

                // Strategy: Keep the one with the lowest ID (usually the original)
                // UNLESS another one has an image and the original doesn't.
                // But we are going to fix images anyway. So lowest ID is safe.

                const sorted = list.sort((a, b) => a.id - b.id);
                const keeper = sorted[0];
                const losers = sorted.slice(1);
                const loserIds = losers.map(l => l.id);

                console.log(`Keeping ID ${keeper.id}, Deleting IDs ${loserIds.join(', ')}`);

                // Update References
                // 1. cityInterests
                await db.update(cityInterests)
                    .set({ cityId: keeper.id })
                    .where(inArray(cityInterests.cityId, loserIds));

                // 2. transportSchedules (Origin)
                await db.update(transportSchedules)
                    .set({ originCityId: keeper.id })
                    .where(inArray(transportSchedules.originCityId, loserIds));

                // 3. transportSchedules (Dest)
                await db.update(transportSchedules)
                    .set({ destCityId: keeper.id })
                    .where(inArray(transportSchedules.destCityId, loserIds));

                // Delete Losers
                await db.delete(cities)
                    .where(inArray(cities.id, loserIds));
            }
        }

        console.log("Deduplication complete. Updating images...");

        // 2. Update Images
        for (const data of cityData) {
            await db.update(cities)
                .set({ imageUrl: data.imageUrl })
                .where(eq(cities.name, data.name));
        }

        console.log("Cleanup finished successfully!");

    } catch (err) {
        console.error("Cleanup failed:", err);
    }

    process.exit(0);
}

cleanup();
