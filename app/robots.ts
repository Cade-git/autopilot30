import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms", "/refunds", "/consumer-health-data", "/support"],
      disallow: ["/api/", "/today", "/settings", "/meals", "/progress", "/groceries", "/household", "/join", "/onboarding", "/agree", "/demo", "/film"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
