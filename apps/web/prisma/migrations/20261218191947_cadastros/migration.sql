-- CreateTable
CREATE TABLE "Driver" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Driver_registration_key" ON "Driver"("registration");

-- AlterTable (novas colunas primeiro)
ALTER TABLE "Vehicle" ADD COLUMN "driverId" TEXT,
ADD COLUMN "pairedAt" TIMESTAMP(3),
ALTER COLUMN "deviceToken" DROP NOT NULL;

-- Migração de dados: cada driverName existente vira um Driver vinculado ao veículo.
-- A matrícula fica provisória ("MIGRADO-<placa>") até ser corrigida no painel.
INSERT INTO "Driver" ("id", "name", "registration")
SELECT 'mig_' || "id", "driverName", 'MIGRADO-' || "plate"
FROM "Vehicle" WHERE "driverName" IS NOT NULL;

UPDATE "Vehicle" SET "driverId" = 'mig_' || "id" WHERE "driverName" IS NOT NULL;

-- Celulares que já têm token contam como pareados.
UPDATE "Vehicle" SET "pairedAt" = "createdAt" WHERE "deviceToken" IS NOT NULL;

ALTER TABLE "Vehicle" DROP COLUMN "driverName";

-- CreateTable
CREATE TABLE "PairingCode" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PairingCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PairingCode_vehicleId_idx" ON "PairingCode"("vehicleId");

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PairingCode" ADD CONSTRAINT "PairingCode_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
