import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

const PROTECTED_PATHS = ["/dashboard", "/admin/organizer", "/admin/super"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const cfg = getSupabasePublicConfig();
  if (!cfg) {
    return response;
  }

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PATHS.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname.startsWith("/admin/organizer") || pathname.startsWith("/admin/super"))) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
    if (appMeta.must_change_password === true) {
      return NextResponse.redirect(new URL("/auth/reset-password?required=1", request.url));
    }

    if (pathname.startsWith("/admin/super") && profile.role !== "super_admin") {
      return NextResponse.redirect(
        new URL(profile.role === "organizer" ? "/admin/organizer" : "/dashboard", request.url)
      );
    }

    if (
      pathname.startsWith("/admin/organizer") &&
      profile.role !== "organizer" &&
      profile.role !== "super_admin"
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
