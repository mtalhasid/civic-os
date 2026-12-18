import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CODES_CSV_PATH = path.join(process.cwd(), "seed-codes.local.csv");

type RoutingFile = {
  corporations: {
    code: string;
    name: string;
    photoUrl: string | null;
  }[];
  departments: Record<
    string,
    { authorityName: string; photoUrl: string | null }
  >;
};

type MlaSeedRow = {
  acId: string;
  constituency: string;
  name: string;
  party: string | null;
  yearsInOffice: number | null;
  photoUrl: string | null;
};

function generateCode(): string {
  return crypto.randomBytes(12).toString("base64url");
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/\((sc|st)\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\((sc|st)\)/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizePhotoUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("./public/")) return `/${url.slice("./public/".length)}`;
  return url;
}

async function ensureAuthorityUser(input: {
  email: string;
  name: string;
  authorityBody: string;
  photoUrl?: string | null;
  mlaId?: string | null;
  codes: { email: string; authorityBody: string; code: string }[];
}): Promise<void> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  const needsCode = !existing?.authorityCodeHash;
  const code = needsCode ? generateCode() : null;
  const hash = code ? await bcrypt.hash(code, 10) : null;

  await prisma.user.upsert({
    where: { email: input.email },
    create: {
      name: input.name,
      email: input.email,
      passwordHash: "",
      role: "AUTHORITY",
      authorityBody: input.authorityBody,
      authorityCodeHash: hash,
      photoUrl: input.photoUrl ?? null,
      mlaId: input.mlaId ?? null,
    },
    update: {
      name: input.name,
      role: "AUTHORITY",
      authorityBody: input.authorityBody,
      photoUrl: input.photoUrl ?? null,
      mlaId: input.mlaId ?? null,
      ...(hash ? { authorityCodeHash: hash } : {}),
    },
  });

  if (code) {
    input.codes.push({
      email: input.email,
      authorityBody: input.authorityBody,
      code,
    });
  }
}

async function main() {
  const codes: { email: string; authorityBody: string; code: string }[] = [];

  const routing = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), "lib", "data", "routing.json"),
      "utf8"
    )
  ) as RoutingFile;

  const departmentBodies: { body: string; name: string; photoUrl: string | null }[] =
    routing.corporations.map((c) => ({
      body: c.code,
      name: c.name,
      photoUrl: normalizePhotoUrl(c.photoUrl),
    }));

  const waterDept = routing.departments.water_supply_and_sewerage;
  const trafficDept = routing.departments.traffic_signals_and_signage;

  departmentBodies.push(
    {
      body: "HMWSSB",
      name: waterDept.authorityName,
      photoUrl: normalizePhotoUrl(waterDept.photoUrl),
    },
    {
      body: "TRAFFIC_POLICE",
      name: trafficDept.authorityName,
      photoUrl: normalizePhotoUrl(trafficDept.photoUrl),
    }
  );

  for (const dept of departmentBodies) {
    const slug = dept.body.toLowerCase().replace(/_/g, "-");
    await ensureAuthorityUser({
      email: `authority+${slug}@civicos.local`,
      name: dept.name,
      authorityBody: dept.body,
      photoUrl: dept.photoUrl,
      codes,
    });
  }

  const mlasRaw = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), "public", "data", "telangana-mlas.json"),
      "utf8"
    )
  ) as MlaSeedRow[];

  const existingMlas = await prisma.mla.findMany();
  const mlaByKey = new Map<string, (typeof existingMlas)[number]>();
  for (const m of existingMlas) {
    if (m.constituency) mlaByKey.set(normalizeKey(m.constituency), m);
  }

  const usedEmails = new Set<string>();
  let mlasCreated = 0;
  let mlasUpdated = 0;

  for (const row of mlasRaw) {
    const key = normalizeKey(row.constituency);
    const existing =
      mlaByKey.get(key) ??
      (await prisma.mla.findFirst({
        where: { constituency: { equals: row.constituency, mode: "insensitive" } },
      }));

    const saved = existing
      ? await prisma.mla.update({
          where: { id: existing.id },
          data: {
            name: row.name,
            party: row.party,
            photoUrl: row.photoUrl,
            yearsInOffice: row.yearsInOffice,
            constituency: row.constituency,
          },
        })
      : await prisma.mla.create({
          data: {
            name: row.name,
            party: row.party,
            photoUrl: row.photoUrl,
            yearsInOffice: row.yearsInOffice,
            constituency: row.constituency,
          },
        });

    if (existing) mlasUpdated += 1;
    else mlasCreated += 1;
    mlaByKey.set(key, saved);

    const slug = slugify(row.constituency) || `mla-${saved.id.slice(0, 8)}`;
    let email = `mla+${slug}@civicos.local`;
    let counter = 2;
    while (usedEmails.has(email)) {
      email = `mla+${slug}-${counter}@civicos.local`;
      counter += 1;
    }
    usedEmails.add(email);

    await ensureAuthorityUser({
      email,
      name: row.name,
      authorityBody: "MLA",
      photoUrl: row.photoUrl,
      mlaId: saved.id,
      codes,
    });
  }

  if (codes.length > 0) {
    const header = "email,authorityBody,code\n";
    const exists = fs.existsSync(CODES_CSV_PATH);
    const rows = codes.map((c) => `${c.email},${c.authorityBody},${c.code}`);
    fs.appendFileSync(
      CODES_CSV_PATH,
      (exists ? "" : header) + rows.join("\n") + "\n"
    );
  }

  console.log(
    JSON.stringify(
      {
        departmentBodies: departmentBodies.map((d) => d.body),
        mlasCreated,
        mlasUpdated,
        authorityUsersTouched: codes.length,
        codesWrittenTo: codes.length > 0 ? CODES_CSV_PATH : null,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error("Failed to seed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
