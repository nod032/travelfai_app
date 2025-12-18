import "dotenv/config";
import { db } from "../db";
import { cities, transportSchedules } from "@shared/schema";
import fs from "fs/promises";
import path from "path";

// Mock Data Generators
const AIRLINES = ["Lufthansa", "Ryanair", "EasyJet", "Air France", "British Airways", "Wizz Air"];
const TRAINS = ["Eurostar", "TGV", "ICE", "RailJet", "Trenitalia"];

async function seed() {
    console.log("🌱 Seeding Transport Database...");

    // 1. Load and Seed Cities
    const citiesPath = path.resolve(process.cwd(), "client/public/data/cities.json");
    const citiesData = JSON.parse(await fs.readFile(citiesPath, "utf-8"));

    // Check if cities exist to avoid dupes? Or just wipe and recreate (dev mode)?
    // For safety, let's just ensure we have IDs.
    // Actually, we should probably clear for this seed.
    // await db.delete(transportSchedules);
    // await db.delete(cities);

    // Upsert Cities
    const cityMap = new Map<string, number>(); // Name -> ID

    for (const c of citiesData) {
        // Try find existing
        // Real implementation would upsert. Roughly:
        // const [inserted] = await db.insert(cities).values({...}).returning({ id: cities.id });
        // For now, simpler: we assume empty or append.
        // Let's assume we insert fresh.

        // We can't verify DB state easily in this script without `eq` import. 
        // We will assume this is a fresh run or we just append.

        const [inserted] = await db.insert(cities).values({
            name: c.name,
            country: "Europe", // cities.json might not have country? Check schema.
            description: c.description,
            imageUrl: c.image,
            latitude: String(c.lat || 0),
            longitude: String(c.lng || 0)
        }).returning({ id: cities.id });

        cityMap.set(c.name, inserted.id);
        console.log(`Inserted City: ${c.name} (ID: ${inserted.id})`);
    }

    // 2. Generate Mock Schedules
    const cityNames = Array.from(cityMap.keys());
    const schedules = [];

    for (const fromCity of cityNames) {
        for (const toCity of cityNames) {
            if (fromCity === toCity) continue;

            const fromId = cityMap.get(fromCity)!;
            const toId = cityMap.get(toCity)!;

            // Determine connectivity (Mock Logic)
            // Major Hubs: London, Paris, Berlin, Rome, Madrid, Amsterdam
            const hubs = ["London", "Paris", "Berlin", "Rome", "Madrid", "Amsterdam", "Frankfurt", "Munich"];
            const isHubRoute = hubs.includes(fromCity) && hubs.includes(toCity);

            // Chance of connection: 
            // Hub-Hub: 100%
            // Hub-Small: 80%
            // Small-Small: 30%
            const rand = Math.random();
            let hasFlight = false;
            let hasTrain = false;

            if (isHubRoute) { hasFlight = true; hasTrain = true; }
            else if (hubs.includes(fromCity) || hubs.includes(toCity)) {
                hasFlight = rand > 0.2;
                hasTrain = rand > 0.5; // Trains less common long distance
            } else {
                hasFlight = rand > 0.7; // Rare direct flights
                hasTrain = rand > 0.6;
            }

            // Generate Flights
            if (hasFlight) {
                const flightsPerDay = isHubRoute ? 5 : 1;
                for (let i = 0; i < flightsPerDay; i++) {
                    schedules.push({
                        originCityId: fromId,
                        destCityId: toId,
                        mode: "flight",
                        carrier: AIRLINES[Math.floor(Math.random() * AIRLINES.length)],
                        departureTime: `${Math.floor(Math.random() * 15 + 6)}:00`, // 06:00 to 21:00
                        durationMins: 60 + Math.floor(Math.random() * 180), // 1-4 hours
                        priceEur: 50 + Math.floor(Math.random() * 200),
                        daysOfWeek: [1, 2, 3, 4, 5, 6, 7] // Daily
                    });
                }
            }

            // Generate Trains
            if (hasTrain) {
                // Trains usually longer, cheaper?
                const duration = 120 + Math.floor(Math.random() * 300);
                const price = 30 + Math.floor(Math.random() * 100);

                schedules.push({
                    originCityId: fromId,
                    destCityId: toId,
                    mode: "train",
                    carrier: TRAINS[Math.floor(Math.random() * TRAINS.length)],
                    departureTime: `${Math.floor(Math.random() * 14 + 6)}:30`,
                    durationMins: duration,
                    priceEur: price,
                    daysOfWeek: [1, 2, 3, 4, 5, 6, 7]
                });
            }
        }
    }

    console.log(`Generating ${schedules.length} schedules...`);

    // Bulk insert in chunks
    const CHUNK_SIZE = 100;
    for (let i = 0; i < schedules.length; i += CHUNK_SIZE) {
        await db.insert(transportSchedules).values(schedules.slice(i, i + CHUNK_SIZE));
    }

    console.log("✅ Seeding Complete!");
    process.exit(0);
}

seed().catch(err => {
    console.error(err);
    process.exit(1);
});
