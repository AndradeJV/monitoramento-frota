import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/admin/ui";
import { EditUserForm } from "../UserForms";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, user] = await Promise.all([
    getCurrentUser(),
    prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, active: true } }),
  ]);
  if (!user) notFound();

  return (
    <>
      <PageHeader title={user.name} subtitle="Editar usuário" />
      <EditUserForm user={user} isSelf={user.id === me?.id} />
    </>
  );
}
