import { NextResponse, type NextRequest } from "next/server";
import { getSafeAuthRedirect } from "@/lib/auth-redirect";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv, reportSupabaseEnvDiagnostics } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname === "/signup" && process.env.ALLOW_PUBLIC_SIGNUP !== "true") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  reportSupabaseEnvDiagnostics("middleware", { dedupeKey: "middleware" });
  const env = getSupabaseEnv();

  if (!env) {
    return NextResponse.next();
  }

  const response = NextResponse.next({
    request: {
      headers: request.headers
    }
  });

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const isProtected =
    pathname.startsWith("/dashboard") ||
    pathname === "/espaces" ||
    pathname === "/hiway" ||
    pathname.startsWith("/lmnp") ||
    pathname.startsWith("/categorisation") ||
    pathname.startsWith("/parametres");

  if (isProtected && !user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthPage && user) {
    const next = getSafeAuthRedirect(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next, request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/espaces",
    "/hiway",
    "/lmnp",
    "/lmnp/:path*",
    "/categorisation",
    "/categorisation/:path*",
    "/parametres",
    "/parametres/:path*",
    "/login",
    "/signup"
  ]
};
