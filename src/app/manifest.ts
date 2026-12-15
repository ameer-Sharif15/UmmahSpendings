import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UMMAH CBT Spendings",
    short_name: "UMMAH CBT",
    description: "Track daily expenses for UMMAH CBT Spendings.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f8f6",
    theme_color: "#065f46",
  };
}
