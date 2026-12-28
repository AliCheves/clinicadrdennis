import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

// Cuenta ficticia propia: no toca las cuentas de demostración.
const CORREO = "dos-pasos@demo.local";
const CONTRASENA = "demo-local-2026";
const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const sinSesion = { auth: { persistSession: false } };
const admin = createClient(URL_SB, process.env.SUPABASE_SERVICE_ROLE_KEY!, sinSesion);

// TOTP estándar (RFC 6238): SHA-1, 30 segundos, 6 dígitos.
function codigo(clave: string, instante = Date.now()): string {
  const bits = [...clave.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(instante / 30_000)));
  const h = createHmac("sha1", bytes).update(contador).digest();
  const i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function borrarCuenta() {
  const { data } = await admin.auth.admin.listUsers();
  const u = data.users.find((x) => x.email === CORREO);
  if (u) await admin.auth.admin.deleteUser(u.id);
}

test.beforeAll(async () => {
  await borrarCuenta();
  const { data } = await admin.auth.admin.createUser({ email: CORREO, password: CONTRASENA, email_confirm: true });
  await admin.from("staff_users").insert({ auth_user_id: data.user!.id, full_name: "Secretaria de Prueba", role: "secretaria" });
});
test.afterAll(borrarCuenta);

async function contrasena(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(CORREO);
  await page.getByLabel("Contraseña").fill(CONTRASENA);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("configura el segundo paso y desde entonces la contraseña sola no da acceso", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await contrasena(page);
  await page.waitForURL(/\/panel\//);

  await page.goto("/login/verificar");
  await page.getByRole("button", { name: "Configurar ahora" }).click();
  await expect(page.getByRole("img", { name: /QR/ })).toBeVisible();
  expect(await page.getByRole("img", { name: /QR/ }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const clave = await page.locator("code").innerText();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByLabel("Código de 6 dígitos").fill(codigo(clave));
  await page.getByRole("button", { name: "Verificar" }).click();
  await page.waitForURL(/\/panel\/agenda/);

  // Otra sesión, solo con la contraseña.
  await page.context().clearCookies();
  await contrasena(page);
  await page.waitForURL(/\/login\/verificar/);
  await page.goto("/panel/pacientes?q=prueba");
  await expect(page).toHaveURL(/\/login\/verificar/);

  // Tampoco por la API, sin pasar por el panel.
  const api = createClient(URL_SB, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, sinSesion);
  await api.auth.signInWithPassword({ email: CORREO, password: CONTRASENA });
  const { data } = await api.from("patients").select("id").limit(1);
  expect(data).toEqual([]);

  await page.getByLabel("Código de 6 dígitos").fill(codigo(clave, Date.now() - 3_600_000));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no es correcto" })).toBeVisible();
  await page.getByLabel("Código de 6 dígitos").fill(codigo(clave));
  await page.getByRole("button", { name: "Verificar" }).click();
  await page.waitForURL(/\/panel\/agenda/);
});
