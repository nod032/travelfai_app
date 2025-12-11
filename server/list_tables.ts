
import 'dotenv/config';
import { db } from "./db";
import { sql } from "drizzle-orm";

async function listTables() {
    console.log("🔍 Scanning database tables...");
    try {
        // Query information_schema for table names
        const tablesQuery = sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE';
    `;

        const { rows: tables } = await db.execute(tablesQuery);

        if (tables.length === 0) {
            console.log("⚠️ No tables found in public schema.");
            return;
        }

        console.log(`\nFound ${tables.length} tables:`);
        console.log("----------------------------------------");
        console.log("Table Name             | Row Count");
        console.log("----------------------------------------");

        for (const row of tables) {
            const tableName = row.table_name as string;
            const countResult = await db.execute(sql.raw(`SELECT count(*) as c FROM "${tableName}"`));
            const count = countResult.rows[0].c;
            console.log(`${tableName.padEnd(22)} | ${count}`);
        }
        console.log("----------------------------------------");

    } catch (error) {
        console.error("❌ Failed to list tables:", error);
    }
    process.exit(0);
}

listTables();
