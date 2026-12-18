import { requireServerSession } from "@/lib/auth/server";
import AppSidebar from "@/components/global/AppSidebar";

export default async function SidebarServer() {
  const session = await requireServerSession();

  const user = session?.user
    ? {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: (session.user as any).image ?? null,
      }
    : null;

  return <AppSidebar user={user} />;
}
