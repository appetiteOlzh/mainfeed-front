import { NextResponse, userAgent, type NextRequest } from "next/server";
import { generateClientId } from "./src/shared/lib/generate-client-id";

const TRY_NOW_URLS = {
  android: "https://play.google.com/store/apps/details?id=com.mainfeed",
  ios: "https://apps.apple.com/kz/app/mainfeed-life-in-pics/id6783309628",
  fallbackPath: "/",
} as const;

const GA_URL = "https://www.google-analytics.com/mp/collect";
const MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const API_SECRET = process.env.GA_API_SECRET;

async function sendGAEvent(
  event: string,
  redirectUrl: string,
  clientId: string,
) {
  if (!MEASUREMENT_ID || !API_SECRET) return;

  try {
    await fetch(
      `${GA_URL}?measurement_id=${encodeURIComponent(MEASUREMENT_ID)}&api_secret=${encodeURIComponent(API_SECRET)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          events: [
            {
              name: event,
              params: { path: redirectUrl },
            },
          ],
        }),
      },
    );
  } catch (err) {
    console.error("GA event error:", err);
  }
}

function resolveClientId(gaCookie: string | undefined): string {
  if (!gaCookie) return generateClientId();
  const parts = gaCookie.split(".");
  return parts.length === 4 ? `${parts[2]}.${parts[3]}` : generateClientId();
}

export async function proxy(req: NextRequest) {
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

  const eventName = isAndroid
    ? "trynow_googleplay"
    : isIos
      ? "trynow_appstore"
      : "trynow_home";

  const gaCookie = req.cookies.get("_ga")?.value;
  const clientId = resolveClientId(gaCookie);

  await sendGAEvent(eventName, targetUrl, clientId);

  const res = NextResponse.redirect(targetUrl, 302);
  res.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  );

  if (!gaCookie) {
    res.cookies.set("_ga", `GA1.1.${clientId}`, {
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
}

export const config = {
  matcher: ["/trynow", "/trynow/:path*"],
};
