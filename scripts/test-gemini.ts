
import "dotenv/config";
import fs from "fs";

async function main() {
    console.log("Starting Model List...");
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
        console.error("No API KEY");
        return;
    }

    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
        console.log(`Fetching: ${url.replace(key, "HIDDEN")}`);
        const response = await fetch(url);
        const data = await response.json();

        console.log("HTTP Status:", response.status);
        if (data.models) {
            const list = data.models.map((m: any) => m.name).join("\n");
            console.log("\nAvailable Models:\n" + list);
            fs.writeFileSync("models-final.txt", list, "utf-8");
        } else {
            console.log("Response Body:", JSON.stringify(data, null, 2));
        }
    } catch (e: any) {
        console.error("Error:", e.message);
    }
}

main();
