
import 'dotenv/config';
import { db } from "./db";
import { users } from "@shared/schema";

async function checkUsers() {
    console.log("🔍 Scanning users...");
    try {
        const allUsers = await db.select().from(users);
        console.log(`Found ${allUsers.length} users:`);
        allUsers.forEach(u => {
            console.log(`- ID: ${u.id}, Username: ${u.username}`);
        });
    } catch (error) {
        console.error("❌ Failed to list users:", error);
    }
    process.exit(0);
}

checkUsers();
