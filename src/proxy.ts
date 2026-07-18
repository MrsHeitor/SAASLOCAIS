import { NextResponse, type NextRequest } from "next/server";

/**
 * Checagem otimista: sem cookie de sessão → /login.
 * A validação real do token acontece no servidor (lib/auth).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const temCookie = Boolean(request.cookies.get("org_sessao")?.value);

  if (pathname === "/login") {
    if (temCookie) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }
  if (!temCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // protege tudo, exceto login, APIs de auth e estáticos
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
