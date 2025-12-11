

async function testCache() {
    const payload = {
        cityName: "Tokyo",
        userInterests: ["tech", "anime"],
        budget: 3000,
        duration: 5
    };

    const url = "http://localhost:5000/api/city-recommendations";

    console.log("--- Request 1 (Expect Cache MISS) ---");
    const start1 = Date.now();
    const res1 = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data1 = await res1.json();
    const dur1 = Date.now() - start1;
    console.log(`Status: ${res1.status}, Time: ${dur1}ms`);
    // console.log("Data:", data1);

    console.log("\n--- Request 2 (Expect Cache HIT) ---");
    const start2 = Date.now();
    const res2 = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data2 = await res2.json();
    const dur2 = Date.now() - start2;
    console.log(`Status: ${res2.status}, Time: ${dur2}ms`);

    if (dur2 < dur1 && dur2 < 500) {
        console.log("\n✅ SUCCESS: Cache hit was significantly faster!");
    } else {
        console.log("\n⚠️ WARNING: Cache might not be working as expected (or first request was already cached).");
    }
}

testCache();
