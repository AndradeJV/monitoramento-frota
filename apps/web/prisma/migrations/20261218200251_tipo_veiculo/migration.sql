-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('CARRO', 'AMBULANCIA', 'VIATURA', 'CAMINHAO', 'ONIBUS', 'VAN', 'MOTO', 'MAQUINA');

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN "type" "VehicleType" NOT NULL DEFAULT 'CARRO';

-- Deduz o tipo dos veículos existentes pelo nome
UPDATE "Vehicle" SET "type" = CASE
  WHEN "name" ILIKE '%ambul%' THEN 'AMBULANCIA'::"VehicleType"
  WHEN "name" ILIKE '%caminh%' OR "name" ILIKE '%coleta%' THEN 'CAMINHAO'::"VehicleType"
  WHEN "name" ILIKE '%nibus%' OR "name" ILIKE '%escolar%' THEN 'ONIBUS'::"VehicleType"
  WHEN "name" ILIKE '%van%' THEN 'VAN'::"VehicleType"
  WHEN "name" ILIKE '%viatura%' OR "name" ILIKE '%guarda%' THEN 'VIATURA'::"VehicleType"
  WHEN "name" ILIKE '%moto%' THEN 'MOTO'::"VehicleType"
  WHEN "name" ILIKE '%trator%' OR "name" ILIKE '%retro%' OR "name" ILIKE '%m_quina%' THEN 'MAQUINA'::"VehicleType"
  ELSE 'CARRO'::"VehicleType" END;
