-- CreateTable
CREATE TABLE "Benevole" (
    "id" UUID NOT NULL,
    "nom" VARCHAR(100) NOT NULL,
    "prenom" VARCHAR(100) NOT NULL,
    "courriel" VARCHAR(255),
    "telephone" VARCHAR(20) NOT NULL,
    "disponibilites" TEXT,
    "taches_preferees" TEXT,
    "mot_de_passe" VARCHAR(255),

    CONSTRAINT "Benevole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quart" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "heure_debut" TIME(0) NOT NULL,
    "heure_fin" TIME(0) NOT NULL,
    "nombre_benevoles_requis" INTEGER NOT NULL,
    "tache" TEXT NOT NULL,

    CONSTRAINT "Quart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inscription" (
    "id" UUID NOT NULL,
    "benevole_id" UUID NOT NULL,
    "quart_id" UUID NOT NULL,
    "presence" BOOLEAN,
    "date_inscription" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Benevole_courriel_key" ON "Benevole"("courriel");

-- CreateIndex
CREATE UNIQUE INDEX "Inscription_benevole_id_quart_id_key" ON "Inscription"("benevole_id", "quart_id");

-- AddForeignKey
ALTER TABLE "Inscription" ADD CONSTRAINT "Inscription_benevole_id_fkey" FOREIGN KEY ("benevole_id") REFERENCES "Benevole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inscription" ADD CONSTRAINT "Inscription_quart_id_fkey" FOREIGN KEY ("quart_id") REFERENCES "Quart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
