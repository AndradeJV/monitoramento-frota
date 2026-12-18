import Dashboard from "@/components/Dashboard";
import { requireUser } from "@/lib/auth";
import { getOrg } from "@/lib/org";

export default async function Home() {
  const user = await requireUser();
  const org = getOrg();
  return (
    <Dashboard
      user={{ name: user.name, role: user.role }}
      org={{ name: org.name, city: org.city, logoUrl: org.logoUrl, mapCenter: org.mapCenter, mapZoom: org.mapZoom }}
    />
  );
}
