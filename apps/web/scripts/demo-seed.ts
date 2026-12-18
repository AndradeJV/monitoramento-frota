// Cria uma frota fictícia variada (8 veículos, todos os tipos) já "pareada",
// para demonstrações e capturas de tela. Use junto com `simulate` e `demo:history`.
// Uso: npm run demo:seed
// NUNCA rodar em produção.
import { PrismaClient, type VehicleType } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/password";

if (process.env.NODE_ENV === "production") {
  console.error("Bloqueado: este script gera dados fictícios e não roda em produção.");
  process.exit(1);
}

const prisma = new PrismaClient();

const FLEET: { name: string; plate: string; type: VehicleType; driver: string; reg: string }[] = [
  { name: "Ambulância SAMU 01", plate: "SAM0A01", type: "AMBULANCIA", driver: "Ana Ribeiro", reg: "5001" },
  { name: "Ambulância UBS 03", plate: "UBS0C03", type: "AMBULANCIA", driver: "Bruno Lima", reg: "5002" },
  { name: "Viatura GCM 12", plate: "GCM1B12", type: "VIATURA", driver: "Carla Souza", reg: "5003" },
  { name: "Coleta de Lixo 07", plate: "COL0G07", type: "CAMINHAO", driver: "Diego Alves", reg: "5004" },
  { name: "Ônibus Escolar 02", plate: "ESC0B02", type: "ONIBUS", driver: "Elisa Martins", reg: "5005" },
  { name: "Van da Saúde 04", plate: "VAN0S04", type: "VAN", driver: "Fábio Costa", reg: "5006" },
  { name: "Moto Fiscalização 01", plate: "MOT0F01", type: "MOTO", driver: "Gabriela Nunes", reg: "5007" },
  { name: "Retroescavadeira 02", plate: "RET0O02", type: "MAQUINA", driver: "Hugo Pereira", reg: "5008" },
];

async function main() {
  for (const f of FLEET) {
    const d = await prisma.driver.upsert({
      where: { registration: f.reg },
      update: {},
      create: { name: f.driver, registration: f.reg },
    });
    await prisma.vehicle.upsert({
      where: { plate: f.plate },
      update: {},
      create: {
        name: f.name,
        plate: f.plate,
        type: f.type,
        driverId: d.id,
        deviceToken: randomBytes(24).toString("hex"),
        pairedAt: new Date(),
      },
    });
    console.log(`${f.name.padEnd(24)} ${f.plate}  ${f.driver}`);
  }

  const email = process.env.DEV_ADMIN_EMAIL;
  const password = process.env.DEV_ADMIN_PASSWORD;
  if (email && password) {
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name: "Central de Operações", role: "ADMIN", passwordHash: await hashPassword(password) },
    });
    console.log(`Admin de demonstração: ${email}`);
  }
}

main().finally(() => prisma.$disconnect());
