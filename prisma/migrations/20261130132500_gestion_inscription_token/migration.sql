ALTER TABLE "Inscription"
ADD COLUMN "gestion_token_hash" CHAR(64);

DROP INDEX IF EXISTS "Benevole_courriel_key";

CREATE UNIQUE INDEX "Inscription_gestion_token_hash_key"
ON "Inscription"("gestion_token_hash");
