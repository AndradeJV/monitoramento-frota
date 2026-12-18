import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import VehicleForm from "../VehicleForm";

export default async function NewVehiclePage() {
  const drivers = await prisma.driver.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, registration: true },
  });
  return (
    <>
      <PageHeader title="Novo veículo" subtitle="Depois de cadastrar, use “Parear celular” para ligar o app do motorista." />
      <VehicleForm drivers={drivers} />
    </>
  );
}
