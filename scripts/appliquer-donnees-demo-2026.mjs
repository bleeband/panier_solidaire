import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import pg from "pg";

config({ quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL est requise.");
}

const { Client } = pg;
const client = new Client({ connectionString: process.env.DATABASE_URL });
const sqlPath = fileURLToPath(new URL("../prisma/donnees-demo-2026.sql", import.meta.url));
const sql = await readFile(sqlPath, "utf8");
const aujourdHuiMontreal = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

await client.connect();

try {
  await client.query("BEGIN");
  await client.query(sql);

  const quartsDisponibles = await client.query(
    `SELECT COUNT(*)::int AS total
       FROM "Quart"
      WHERE date >= $1::date`,
    [aujourdHuiMontreal],
  );
  const rapport = await client.query(
    `SELECT EXTRACT(QUARTER FROM q.date)::int AS trimestre,
            COUNT(*)::int AS presences,
            ROUND(SUM(EXTRACT(EPOCH FROM (q.heure_fin - q.heure_debut)) / 3600)::numeric, 2) AS heures
       FROM "Inscription" i
       JOIN "Quart" q ON q.id = i.quart_id
      WHERE i.presence = TRUE
        AND q.date >= DATE '2026-01-01'
        AND q.date < DATE '2027-01-01'
      GROUP BY EXTRACT(QUARTER FROM q.date)
      ORDER BY trimestre`,
  );

  await client.query("COMMIT");
  console.log(JSON.stringify({
    aujourdHuiMontreal,
    quartsDisponibles: quartsDisponibles.rows[0].total,
    rapport2026: rapport.rows.map((ligne) => ({
      trimestre: ligne.trimestre,
      presences: ligne.presences,
      heures: Number(ligne.heures),
    })),
  }, null, 2));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
