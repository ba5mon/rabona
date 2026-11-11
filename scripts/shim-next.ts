// For scripts run outside Next (tsx): `next/headers` only works inside a request, and importing it pulls in React
// client code that fails under --conditions=react-server. Scripts import this first; there is no request, so no
// cookies and no headers (the language falls back to English).
import Module from "module";
const M = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = M._load;
M._load = function (request: string, ...rest: unknown[]) {
  if (request === "next/headers") return { cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() };
  // sign-in (Auth.js) can't load outside Next: no request means nobody is signed in
  if (request === "@/auth" || request.endsWith("/src/auth") || request === "next-auth" || request.startsWith("next-auth/")) return { auth: async () => null, signIn: async () => {}, signOut: async () => {}, handlers: {} };
  return load.call(this, request, ...rest);
};
