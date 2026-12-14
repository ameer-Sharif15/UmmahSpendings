import { AppShell } from "@/components/AppShell";
import { TodayDashboard } from "@/components/TodayDashboard";

export default function HomePage() {
  return (
    <AppShell>
      <TodayDashboard />
    </AppShell>
  );
}
