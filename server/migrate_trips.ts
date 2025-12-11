
import 'dotenv/config';
import { db } from "./db";
import { sql } from "drizzle-orm";

async function migrate() {
    console.log("🛠️ Starting manual migration...");
    try {
        // Add 'name' column if it doesn't exist
        await db.execute(sql`
            DO $$ 
            BEGIN 
                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='trips' AND column_name='name') THEN 
                    ALTER TABLE trips ADD COLUMN name text; 
                    RAISE NOTICE 'Added name column';
                END IF; 
            END $$;
        `);

        // Add 'updated_at' column if it doesn't exist
        await db.execute(sql`
            DO $$ 
            BEGIN 
                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='trips' AND column_name='updated_at') THEN 
                    ALTER TABLE trips ADD COLUMN updated_at timestamp DEFAULT now(); 
                    RAISE NOTICE 'Added updated_at column';
                END IF; 
            END $$;
        `);

        console.log("✅ Migration completed successfully.");
    } catch (error) {
        console.error("❌ Migration failed:", error);
    }
    process.exit(0);
}

migrate();
