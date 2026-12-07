ALTER TABLE "RappelSms"
ADD COLUMN "type" VARCHAR(20) NOT NULL DEFAULT 'RAPPEL';

DROP INDEX "RappelSms_inscription_id_quart_id_key";

CREATE UNIQUE INDEX "RappelSms_inscription_id_quart_id_type_key"
ON "RappelSms"("inscription_id", "quart_id", "type");
