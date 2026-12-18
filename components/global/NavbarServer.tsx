import { requireServerSession } from "@/lib/auth/server";
import Navbar from "@/components/global/Navbar";

export default async function NavbarServer() {
  const session = await requireServerSession();

  const user = session?.user
    ? {
        id: (session.user as any).id as string,
        name: session.user.name ?? null,
        role: (session.user as any).role as "CITIZEN" | "AUTHORITY",
      }
    : null;

  return <Navbar user={user} />;
}
