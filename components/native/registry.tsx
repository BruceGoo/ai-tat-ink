import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AiPage from "./AiPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import CoverUpPage from "./CoverUpPage";
import HuatiziWenshenPage from "./HuatiziWenshenPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import StylesPage from "./StylesPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/ai/": AiPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/cover-up/": CoverUpPage,
  "/huatizi-wenshen/": HuatiziWenshenPage,
  "/new-page/": HuatiziWenshenPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/styles/": StylesPage,
  "/terms/": TermsPage,
};

