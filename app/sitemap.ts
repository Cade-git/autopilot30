import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/onboarding`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/signin`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/consumer-health-data`, changeFrequency: "monthly", priority: 0.3 },
  ];
}
