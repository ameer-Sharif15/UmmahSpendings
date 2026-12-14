import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UmmahSpendings — Ummah University Expense Tracker",
    short_name: "UmmahSpendings",
    description: "Track daily expenses at Ummah University of Nigeria.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f8f6",
    theme_color: "#065f46",
  };
}
