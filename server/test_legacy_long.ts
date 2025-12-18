
import { generateLegacyTrip } from "./legacy_logic";

const mockTransport = {
    "paris": {
        "london": [{ cost: 100, durationHrs: 2, mode: "train" }],
        "berlin": [{ cost: 150, durationHrs: 8, mode: "train" }]
    },
    "london": {
        "edinburgh": [{ cost: 80, durationHrs: 4, mode: "train" }],
        "paris": [{ cost: 100, durationHrs: 2, mode: "train" }]
    },
    "edinburgh": {
        "london": [{ cost: 80, durationHrs: 4, mode: "train" }]
    },
    "berlin": {
        "paris": [{ cost: 150, durationHrs: 8, mode: "train" }]
    }
};

const mockCities = [
    { name: "Paris", popularity: 100 },
    { name: "London", popularity: 95 },
    { name: "Berlin", popularity: 90 },
    { name: "Edinburgh", popularity: 80 }
];

async function runTest() {
    console.log("Testing Long Trip Logic...");

    // Case 2: Long Trip (30 days) - Should move and prevent stuck
    const trip = await generateLegacyTrip(
        {
            origin: "Paris",
            durationDays: 30,
            maxBudget: 5000,
            interests: [],
            departureDate: "2025-06-01"
        },
        mockTransport,
        mockCities,
        {}
    );

    console.log("Path Length:", trip.path.length);
    // Count unique cities
    const unique = new Set(trip.path).size;
    console.log("Unique Cities:", unique);

    // Check for Stagnation
    let maxConsecutive = 0;
    let current = 0;
    let lastCity = "";
    for (const c of trip.path) {
        if (c === lastCity) current++;
        else {
            if (current > maxConsecutive) maxConsecutive = current;
            current = 1;
            lastCity = c;
        }
    }
    if (current > maxConsecutive) maxConsecutive = current;

    console.log("Max Consecutive Days:", maxConsecutive);

    if (maxConsecutive < 10) {
        console.log("✅ Pacing Success: Max consecutive stay reasonable.");
    } else {
        console.error("❌ Pacing Fail: Stayed too long:", maxConsecutive);
    }
}

runTest();
