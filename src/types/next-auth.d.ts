import "next-auth";

declare module "next-auth" {
  interface Session {
    playerId?: string;
    provider?: string;
  }
}
