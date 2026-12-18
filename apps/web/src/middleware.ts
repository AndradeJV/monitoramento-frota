import { NextResponse, type NextRequest } from "next/server";

// Barreira rápida: sem cookie de sessão, manda para o login.
// A validação real da sessão (banco) acontece nas páginas e nas rotas de API.
export function middleware(req: NextRequest) {
  if (req.cookies.has("frota_session")) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = req.nextUrl.pathname === "/" ? "" : `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Tudo, exceto: login, APIs (respondem 401 por conta própria), assets do Next e favicon.
  matcher: ["/((?!login|privacidade|setup|api|_next/static|_next/image|favicon.ico).*)"],
};
