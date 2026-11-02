import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { cookies } from "next/headers";
import { linkAccount, PLAYER_COOKIE } from "@/server/accounts";

// Behind Render's proxy the app sees itself as localhost:10000, which would end up in the Google
// callback URL. Fall back to the public address Render provides; AUTH_URL (custom domain) wins.
if (!process.env.AUTH_URL && process.env.RENDER_EXTERNAL_URL) process.env.AUTH_URL = process.env.RENDER_EXTERNAL_URL;

export const GOOGLE_ENABLED = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
/** Local test sign-in: never available in production builds. */
export const DEV_LOGIN_ENABLED = process.env.NODE_ENV !== "production" && process.env.RABONA_DEV_LOGIN !== "off";

const providers: Provider[] = [];
if (GOOGLE_ENABLED) providers.push(Google);
if (DEV_LOGIN_ENABLED) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Local test sign-in",
      credentials: { name: { label: "Name", type: "text" } },
      authorize: async (c) => {
        const name = String(c?.name ?? "").trim().slice(0, 20);
        if (name.length < 2) return null;
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return { id: `dev-${slug}`, name, email: `${slug}@test.localhost` };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt" },
  trustHost: true,
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, account, user }) {
      if (account) {
        token.playerId = await linkAccount({
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          name: user?.name, email: user?.email, image: user?.image,
        });
        token.provider = account.provider;
      }
      return token;
    },
    async session({ session, token }) {
      session.playerId = token.playerId as string | undefined;
      session.provider = token.provider as string | undefined;
      return session;
    },
  },
  events: {
    async signOut() {
      // Drop the browser's player cookie so the next visitor on this device starts anonymous.
      try {
        (await cookies()).delete(PLAYER_COOKIE);
      } catch {}
    },
  },
});
