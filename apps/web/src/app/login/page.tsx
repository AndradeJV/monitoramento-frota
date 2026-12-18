import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import LoginForm from "./LoginForm";
import { getOrg } from "@/lib/org";
import { prisma } from "@/lib/db";

export const metadata = { title: "Entrar · Monitoramento da Frota" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  // Instalação nova (nenhum usuário): vai para o primeiro acesso.
  if ((await prisma.user.count()) === 0) redirect("/setup");
  const { next } = await searchParams;
  const org = getOrg();

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm">
        {org.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={org.logoUrl} alt="" className="mb-4 h-14 w-14 object-contain" />
        )}
        <p className="text-sm font-medium text-gray-500">{org.name}</p>
        <h1 className="text-xl font-semibold text-gray-900">Monitoramento da Frota</h1>
        <p className="mb-6 mt-1 text-sm text-gray-600">Acesso restrito à central de operações.</p>
        <LoginForm next={next} />
        <p className="mt-6 text-center text-xs text-gray-500">
          <a href="/privacidade" className="underline hover:text-gray-700">
            Política de privacidade
          </a>
        </p>
      </div>
    </main>
  );
}
