import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import AuthorityLogin from "./_components/AuthorityLogin";

export const metadata: Metadata = { title: "Authority Sign In" };
export const dynamic = "force-dynamic";

export default async function AuthoritiesPage() {
  const [departments, mlas] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: "AUTHORITY",
        authorityBody: { not: "MLA" },
        authorityCodeHash: { not: null },
      },
      select: { id: true, name: true, authorityBody: true, photoUrl: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: {
        role: "AUTHORITY",
        authorityBody: "MLA",
        authorityCodeHash: { not: null },
      },
      select: {
        id: true,
        name: true,
        photoUrl: true,
        mla: { select: { constituency: true, party: true, photoUrl: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <AuthorityLogin
      departments={departments.map((d) => ({
        id: d.id,
        name: d.name,
        subtitle: d.authorityBody ?? "Department",
        photoUrl: d.photoUrl ?? null,
      }))}
      mlas={mlas.map((m) => ({
        id: m.id,
        name: m.name,
        subtitle: m.mla?.constituency
          ? `${m.mla.constituency}${m.mla.party ? ` · ${m.mla.party}` : ""}`
          : "MLA",
        photoUrl: m.photoUrl ?? m.mla?.photoUrl ?? null,
      }))}
    />
  );
}
