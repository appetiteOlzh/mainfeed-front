import { NextResponse, userAgent, type NextRequest } from "next/server";

const TRY_NOW_URLS = {
  android: "https://play.google.com/store/apps/details?id=com.mainfeed",
  ios: "https://apps.apple.com/kz/app/mainfeed-life-in-pics/id6783309628",
  fallbackPath: "/",
} as const;

export function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  if (pathname !== "/trynow" && !pathname.startsWith("/trynow/")) {
    return NextResponse.next();
  }

  const rawUserAgent = req.headers.get("user-agent") || "";
  const {
    os: { name: detectedOS },
  } = userAgent({ headers: req.headers });

  const isIos =
    detectedOS === "iOS" ||
    /iPad|iPhone|iPod/i.test(rawUserAgent) ||
    (rawUserAgent.includes("Macintosh") && /Mobile\//.test(rawUserAgent));

  const isAndroid = detectedOS === "Android" || /Android/i.test(rawUserAgent);

  const targetUrl = isAndroid
    ? TRY_NOW_URLS.android
    : isIos
      ? TRY_NOW_URLS.ios
      : new URL(TRY_NOW_URLS.fallbackPath, req.url).toString();

  const res = NextResponse.redirect(targetUrl, 302);
  res.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  );
  return res;
}

export const config = {
  matcher: ["/trynow", "/trynow/:path*"],
};
