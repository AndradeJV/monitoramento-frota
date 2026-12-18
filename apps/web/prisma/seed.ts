import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

// Dados de exemplo para desenvolvimento. Celulares são pareados pelo painel
// (Administração → Veículos → Parear celular), não aqui.
const prisma = new PrismaClient();

const data = [
  { vehicle: { name: "Ambulância 01", plate: "ABC1D23", type: "AMBULANCIA" as const }, driver: { name: "Motorista A", registration: "1001" } },
  { vehicle: { name: "Caminhão Coleta 07", plate: "EFG4H56", type: "CAMINHAO" as const }, driver: { name: "Motorista B", registration: "1002" } },
  { vehicle: { name: "Van Saúde 02", plate: "IJK7L89", type: "VAN" as const }, driver: { name: "Motorista C", registration: "1003" } },
];

async function main() {
  for (const { vehicle, driver } of data) {
    const d = await prisma.driver.upsert({
      where: { registration: driver.registration },
      update: {},
      create: driver,
    });
    const v = await prisma.vehicle.upsert({
      where: { plate: vehicle.plate },
      update: {},
      create: { ...vehicle, driverId: d.id },
    });
    console.log(`${v.name.padEnd(22)} placa ${v.plate}  motorista: ${d.name}`);
  }

  // Admin de teste local, a partir do .env (nunca em produção).
  const email = process.env.DEV_ADMIN_EMAIL;
  const password = process.env.DEV_ADMIN_PASSWORD;
  if (email && password && process.env.NODE_ENV !== "production") {
    await prisma.user.upsert({
      where: { email },
      update: { passwordHash: await hashPassword(password), role: "ADMIN", active: true },
      create: { email, name: "Admin (teste local)", passwordHash: await hashPassword(password), role: "ADMIN" },
    });
    console.log(`Admin de teste: ${email} (senha em apps/web/.env → DEV_ADMIN_PASSWORD)`);
  }
}

main().finally(() => prisma.$disconnect());
