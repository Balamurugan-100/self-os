import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });

try {
  const dir = join(process.cwd(), "db");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    const sql = await readFile(join(dir, file), "utf8");
    console.log(`Applying ${file}...`);
    await pool.query(sql);
  }

  console.log("Migration complete.");
} finally {
  await pool.end();
}
