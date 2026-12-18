import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getOrg } from "@/lib/org";
import SetupForm from "./SetupForm";

export const metadata = { title: "Instalação · Monitoramento da Frota" };
export const dynamic = "force-dynamic";

// Primeiro acesso de uma instalação nova: cria o primeiro administrador.
// Some sozinha assim que existir qualquer usuário.
export default async function SetupPage() {
  if ((await prisma.user.count()) > 0) redirect("/login");
  const org = getOrg();
  const enabled = (process.env.SETUP_TOKEN ?? "").length >= 16;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <p className="text-sm font-medium text-gray-500">{org.name}</p>
        <h1 className="text-xl font-semibold text-gray-900">Instalação do Monitoramento da Frota</h1>
        <p className="mb-6 mt-1 text-sm text-gray-600">Crie o primeiro administrador do sistema.</p>
        {enabled ? (
          <SetupForm />
        ) : (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Defina <code>SETUP_TOKEN</code> (16+ caracteres) no arquivo <code>.env</code> do servidor e reinicie para
            liberar a instalação.
          </p>
        )}
      </div>
    </main>
  );
}
