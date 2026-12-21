// Carga .env.local y se niega a correr fuera de Supabase local (AGENTS.md, regla 5).
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
let host = "";
try {
  host = new URL(url).hostname;
} catch {
  // sin URL
}
if (host !== "127.0.0.1" && host !== "localhost") {
  throw new Error(`Las pruebas de integración solo corren contra Supabase local (recibí "${host}").`);
}
