ALTER TABLE "Benevole"
ADD COLUMN "consentement_sms" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "consentement_sms_le" TIMESTAMP(3),
ADD COLUMN "retrait_sms_le" TIMESTAMP(3);

CREATE TABLE "RappelSms" (
    "id" UUID NOT NULL,
    "inscription_id" UUID NOT NULL,
    "quart_id" UUID NOT NULL,
    "statut" VARCHAR(20) NOT NULL,
    "twilio_message_sid" VARCHAR(34),
    "erreur_code" VARCHAR(20),
    "cree_le" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "envoye_le" TIMESTAMP(3),

    CONSTRAINT "RappelSms_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RappelSms_inscription_id_quart_id_key"
ON "RappelSms"("inscription_id", "quart_id");

CREATE INDEX "RappelSms_quart_id_statut_idx"
ON "RappelSms"("quart_id", "statut");

ALTER TABLE "RappelSms"
ADD CONSTRAINT "RappelSms_inscription_id_fkey"
FOREIGN KEY ("inscription_id") REFERENCES "Inscription"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RappelSms"
ADD CONSTRAINT "RappelSms_quart_id_fkey"
FOREIGN KEY ("quart_id") REFERENCES "Quart"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
