import { getServerSession } from "next-auth";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { prisma } from "@/lib/prisma";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LOCKOUT_MS = 10 * 60 * 1000;
const RATE_MAX_FAILURES = 5;

const failedAttempts = new Map<
  string,
  { count: number; firstAt: number; lockedUntil: number }
>();

function isLockedOut(authorityId: string): boolean {
  const entry = failedAttempts.get(authorityId);
  if (!entry) return false;
  if (entry.lockedUntil > Date.now()) return true;
  if (Date.now() - entry.firstAt > RATE_WINDOW_MS) {
    failedAttempts.delete(authorityId);
  }
  return false;
}

function recordFailure(authorityId: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(authorityId);
  if (!entry || now - entry.firstAt > RATE_WINDOW_MS) {
    failedAttempts.set(authorityId, {
      count: 1,
      firstAt: now,
      lockedUntil: 0,
    });
    return;
  }
  entry.count += 1;
  if (entry.count >= RATE_MAX_FAILURES) {
    entry.lockedUntil = now + RATE_LOCKOUT_MS;
    entry.count = 0;
    entry.firstAt = now;
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      name: "Authority",
      credentials: {
        authorityId: { label: "Authority", type: "text" },
        code: { label: "Code", type: "password" },
      },
      authorize: async (credentials) => {
        const authorityId = credentials?.authorityId?.trim();
        const code = credentials?.code;
        if (!authorityId || !code) return null;
        if (isLockedOut(authorityId)) return null;

        const user = await prisma.user.findUnique({
          where: { id: authorityId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            authorityCodeHash: true,
          },
        });

        if (!user || user.role !== "AUTHORITY" || !user.authorityCodeHash) {
          recordFailure(authorityId);
          return null;
        }

        const ok = await bcrypt.compare(code, user.authorityCodeHash);
        if (!ok) {
          recordFailure(authorityId);
          return null;
        }

        failedAttempts.delete(authorityId);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/" },
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;

      const existing = await prisma.user.findUnique({
        where: { email: user.email },
      });

      if (!existing) {
        await prisma.user.create({
          data: {
            name: user.name ?? "Citizen",
            email: user.email,
            passwordHash: "",
            role: "CITIZEN",
          },
        });
      }

      return true;
    },
    async jwt({ token, user, account, profile }) {
      if (profile && 'picture' in profile && typeof profile.picture === 'string') {
        token.picture = profile.picture;
      }
      if (user?.image) {
        token.picture = user.image;
      }
      if (user?.email) {
        const dbUser = await prisma.user.findUnique({
          where: { email: user.email },
          select: { id: true, role: true, authorityBody: true, mlaId: true },
        });
        if (dbUser) {
          token.id = dbUser.id;
          token.role = dbUser.role;
          token.authorityBody = dbUser.authorityBody ?? null;
          token.mlaId = dbUser.mlaId ?? null;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).authorityBody = (token as any).authorityBody ?? null;
        (session.user as any).mlaId = (token as any).mlaId ?? null;
        (session.user as any).image = token.picture ?? null;
      }
      return session;
    },
  },
};

export function requireServerSession() {
  return getServerSession(authOptions);
}
