import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import DriverForm from "../DriverForm";

export default async function EditDriverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const driver = await prisma.driver.findUnique({ where: { id } });
  if (!driver) notFound();

  return (
    <>
      <PageHeader title={driver.name} subtitle="Editar motorista" />
      <DriverForm driver={driver} />
    </>
  );
}
