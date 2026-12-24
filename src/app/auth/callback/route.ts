import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthErrorDescription = searchParams.get("error_description");
  const next = searchParams.get("next") ?? "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const redirectOrigin =
    forwardedHost && !forwardedHost.startsWith("localhost")
      ? `${forwardedProto}://${forwardedHost}`
      : siteUrl || origin;

  if (oauthError) {
    const loginUrl = new URL(`${redirectOrigin}/login`);
    loginUrl.searchParams.set("error", oauthError);
    if (oauthErrorDescription) {
      loginUrl.searchParams.set("message", oauthErrorDescription);
    }
    if (safeNext !== "/") {
      loginUrl.searchParams.set("next", safeNext);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${redirectOrigin}${safeNext}`);
    }
    const loginUrl = new URL(`${redirectOrigin}/login`);
    loginUrl.searchParams.set("error", "auth_callback_failed");
    loginUrl.searchParams.set("message", error.message);
    if (safeNext !== "/") {
      loginUrl.searchParams.set("next", safeNext);
    }
    return NextResponse.redirect(loginUrl);
  }

  const loginUrl = new URL(`${redirectOrigin}/login`);
  loginUrl.searchParams.set("error", "missing_auth_code");
  if (safeNext !== "/") {
    loginUrl.searchParams.set("next", safeNext);
  }
  return NextResponse.redirect(loginUrl);
}
