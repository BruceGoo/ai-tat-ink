"use client";

// The site's measurement loader. Renders nothing; on a production build it
// reads the owner's analyticsTags out of lib/site-config.json and appends one
// <script> per configured tag to <head>, after writing that vendor's
// bootstrap as ordinary code (never as script text, so the CSP manifest has
// no inline hash to carry for it). A preview build (NEXT_PUBLIC_BUILD_ENV !=
// "production") appends nothing: measurement is the live page's job only.
//
// Every URL this file names is one of the four sanctioned measurement
// bootstrap hosts (googletagmanager, clarity.ms, cloudflareinsights) or the
// owner's own configured Plausible src read from the config — no other
// address may appear here. The GA4 id is a public identifier
// ($SHIPSITE_PUBLIC_NAMES), not a secret.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

const IS_PRODUCTION_BUILD = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

type PlausibleTag = { src?: string; domain?: string } | null | undefined;
type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: PlausibleTag;
};

function appendScript(src: string, attrs: Record<string, string> = {}) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsLoader() {
  useEffect(() => {
    if (!IS_PRODUCTION_BUILD) return;
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags || typeof tags !== "object") return;
    // React may run this effect twice (StrictMode, a remount): one tag set
    // per vendor, never two.
    const marker = "__shipsiteAnalyticsLoaded";
    const w = window as typeof window & Record<string, unknown>;
    if (w[marker]) return;
    w[marker] = true;

    if (typeof tags.ga4 === "string" && tags.ga4) {
      const dataLayer = (w.dataLayer as unknown[]) || [];
      w.dataLayer = dataLayer;
      // gtag's queue keeps its arguments object so the vendor script can
      // replay everything queued before it arrives.
      const gtag = function (...args: unknown[]) {
        dataLayer.push(args);
      };
      w.gtag = gtag;
      gtag("js", new Date());
      gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
    }

    if (typeof tags.clarity === "string" && tags.clarity) {
      w.clarity =
        w.clarity ||
        function (...args: unknown[]) {
          const clarity = w.clarity as unknown as { q: unknown[] };
          clarity.q = clarity.q || [];
          clarity.q.push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${tags.clarity}`);
    }

    if (typeof tags.gtm === "string" && tags.gtm) {
      const dataLayer = (w.dataLayer as unknown[]) || [];
      w.dataLayer = dataLayer;
      dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
    }

    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    if (tags.plausible?.src) {
      // The src is the owner's config value, never written here; only an
      // https address is loaded.
      try {
        const src = tags.plausible.src;
        if (new URL(src).protocol === "https:") {
          appendScript(src, { "data-domain": tags.plausible.domain ?? "" });
        }
      } catch {
        // An unparseable src simply loads nothing.
      }
    }
  }, []);

  return null;
}
