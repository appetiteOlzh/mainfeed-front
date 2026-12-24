import { NextResponse, userAgent, type NextRequest } from "next/server";
import { generateClientId } from "./src/shared/lib/generate-client-id";

const TRY_NOW_URLS = {
  android: "https://play.google.com/store/apps/details?id=com.mainfeed",
  ios: "https://apps.apple.com/kz/app/mainfeed-life-in-pics/id6783309628",
  fallbackPath: "/",
} as const;

const GA_URL = "https://www.google-analytics.com/mp/collect";

interface UtmParams {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
  rawQueryString: string;
}

function extractUtmParams(searchParams: URLSearchParams): UtmParams {
  const source = searchParams.get("utm_source")?.trim() || undefined;
  const medium = searchParams.get("utm_medium")?.trim() || undefined;
  const campaign = searchParams.get("utm_campaign")?.trim() || undefined;
  const term = searchParams.get("utm_term")?.trim() || undefined;
  const content = searchParams.get("utm_content")?.trim() || undefined;

  const utmEntries = [
    source ? ["utm_source", source] : null,
    medium ? ["utm_medium", medium] : null,
    campaign ? ["utm_campaign", campaign] : null,
    term ? ["utm_term", term] : null,
    content ? ["utm_content", content] : null,
  ].filter((entry): entry is [string, string] => entry !== null);

  const rawQueryString = new URLSearchParams(utmEntries).toString();

  return { source, medium, campaign, term, content, rawQueryString };
}

function buildTargetUrl(params: {
  isAndroid: boolean;
  isIos: boolean;
  req: NextRequest;
  utm: UtmParams;
}): string {
  const { isAndroid, isIos, req, utm } = params;

  if (isAndroid) {
    if (!utm.rawQueryString) return TRY_NOW_URLS.android;
    const url = new URL(TRY_NOW_URLS.android);
    url.searchParams.set("referrer", utm.rawQueryString);
    return url.toString();
  }

  if (isIos) {
    return TRY_NOW_URLS.ios;
  }

  const fallbackUrl = new URL(TRY_NOW_URLS.fallbackPath, req.url);
  req.nextUrl.searchParams.forEach((value, key) => {
    fallbackUrl.searchParams.set(key, value);
  });
  return fallbackUrl.toString();
}

async function sendGAEvent(params: {
  event: string;
  targetUrl: string;
  pageLocation: string;
  referer: string | null;
  userAgent: string;
  clientId: string;
  utm: UtmParams;
}) {
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const apiSecret = process.env.GA_API_SECRET;
  if (!measurementId || !apiSecret) return;

  try {
    await fetch(
      `${GA_URL}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": params.userAgent,
        },
        signal: AbortSignal.timeout(1500),
        body: JSON.stringify({
          client_id: params.clientId,
          events: [
            {
              name: params.event,
              params: {
                path: params.targetUrl,
                page_location: params.pageLocation,
                page_referrer: params.referer ?? undefined,
                source: params.utm.source,
                medium: params.utm.medium,
                campaign: params.utm.campaign,
                term: params.utm.term,
                content: params.utm.content,
                engagement_time_msec: 100,
                transport_type: "server_proxy",
              },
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

  const utm = extractUtmParams(req.nextUrl.searchParams);
  const targetUrl = buildTargetUrl({ isAndroid, isIos, req, utm });

  const eventName = isAndroid
    ? "trynow_googleplay"
    : isIos
      ? "trynow_appstore"
      : "trynow_home";

  const gaCookie = req.cookies.get("_ga")?.value;
  const clientId = resolveClientId(gaCookie);

  await sendGAEvent({
    event: eventName,
    targetUrl,
    pageLocation: req.url,
    referer: req.headers.get("referer"),
    userAgent: rawUserAgent,
    clientId,
    utm,
  });

  const res = NextResponse.redirect(targetUrl, 302);
  res.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  );

  if (!gaCookie) {
    res.cookies.set("_ga", `GA1.1.${clientId}`, {
      maxAge: 60 * 60 * 24 * 365,
      path: "/",
      sameSite: "lax",
    });
  }

  return res;
}

export const config = {
  matcher: ["/trynow", "/trynow/:path*"],
};
