import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "@/app/login/actions";
import AdminNav from "./AdminNav";

export const metadata = { title: "Administração · Monitoramento da Frota" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="font-semibold text-gray-900">
            ← Mapa
          </Link>
          <AdminNav />
          <div className="ml-auto flex items-center gap-3 text-sm text-gray-600">
            <span className="hidden sm:inline">{user.name}</span>
            <form action={logout}>
              <button className="underline hover:text-gray-900">Sair</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
