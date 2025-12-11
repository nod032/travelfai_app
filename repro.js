
const payload = {
    // ID REMOVED
    name: "Test Trip " + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tripDays: [
        {
            day: 1,
            city: "Paris",
            date: "2025-12-12",
            activities: [],
            dailyCost: 100
        }
    ],
    totalCost: 100,
    totalTravelTime: 0,
    remainingBudget: 900,
    origin: "Paris",
    duration: 3,
    budget: 1000,
    transportPreferences: ["train"],
    interests: ["food"],
    departureDate: "2025-12-12"
};

console.log("Sending payload WITHOUT ID...");

fetch("http://localhost:5000/api/trips", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
})
    .then(async r => {
        console.log("Status:", r.status);
        const text = await r.text();
        console.log("Body:", text);
    })
    .catch(e => console.error("Error:", e));
