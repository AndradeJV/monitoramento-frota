import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import VehicleForm from "../VehicleForm";

export default async function EditVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [vehicle, drivers] = await Promise.all([
    prisma.vehicle.findUnique({
      where: { id },
      select: { id: true, name: true, plate: true, type: true, driverId: true, active: true },
    }),
    prisma.driver.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, registration: true },
    }),
  ]);
  if (!vehicle) notFound();

  return (
    <>
      <PageHeader title={vehicle.name} subtitle="Editar veículo" />
      <VehicleForm vehicle={vehicle} drivers={drivers} />
    </>
  );
}
