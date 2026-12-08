// Still pictures of each gallery template's sample card (public/posters/<template>.webp).
//
// Used by the template gallery's tiles (/templates) and by the home page's drawer phones,
// which show a picture instead of building three more whole cards on first load
// (components/home/live-showcase.tsx). Not under public/templates: /templates is the gallery.
//
// Re-run after adding a template or changing one's sample card:
//   1. In one terminal, a server with sample data only (no Firebase, no telemetry):
//        PowerShell: $env:NEXT_PUBLIC_DATA_SOURCE="mock"; $env:NEXT_PUBLIC_USE_EMULATORS="0"; npx next dev -p 3100
//   2. npx tsx scripts/template-posters.ts http://localhost:3100 [template-id ...]
// With no ids it takes every gallery template (lib/gallery.ts). Needs Chrome (set CHROME_PATH
// if it isn't in the usual place) and Node 22+.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GALLERY_TEMPLATES } from "../lib/gallery";

const [baseArg, ...only] = process.argv.slice(2);
const base = (baseArg ?? "http://localhost:3100").replace(/\/$/, "");
const ids = only.length > 0 ? only : GALLERY_TEMPLATES.map((t) => t.id);
const outDir = path.join(process.cwd(), "public", "posters");
const chromePath =
  process.env.CHROME_PATH ??
  ({
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    linux: "google-chrome",
  } as Record<string, string>)[process.platform];

type Reply = { id?: number; result?: { data?: string } };
type Target = { type: string; webSocketDebuggerUrl: string };

async function main() {
  const port = 9400 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tapik-posters-"));
  const chrome = spawn(chromePath, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  try {
    let page: Target | undefined;
    for (let i = 0; i < 50 && !page; i++) {
      await sleep(200);
      const targets = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => null)) as Target[] | null;
      page = targets?.find((t) => t.type === "page");
    }
    if (!page) throw new Error("Chrome didn't start. Set CHROME_PATH.");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let id = 0;
    const pending = new Map<number, (m: Reply) => void>();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as Reply;
      if (m.id && pending.has(m.id)) {
        pending.get(m.id)!(m);
        pending.delete(m.id);
      }
    });
    const cmd = (method: string, params: object = {}) =>
      new Promise<Reply>((r) => {
        const i = ++id;
        pending.set(i, r);
        ws.send(JSON.stringify({ id: i, method, params }));
      });

    await cmd("Page.enable");
    // A phone-width layout (DevicePreview "phone"), twice the pixels for sharp tiles, entrance motion off.
    await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    fs.mkdirSync(outDir, { recursive: true });

    for (const t of ids) {
      await cmd("Page.navigate", { url: `${base}/design/preview/${t}` });
      await sleep(6000); // photos and fonts
      // A dev server draws its badge over the page; it isn't part of the card.
      await cmd("Runtime.evaluate", { expression: "document.querySelectorAll('nextjs-portal').forEach((el) => el.remove())" });
      const shot = await cmd("Page.captureScreenshot", { format: "webp", quality: 80 });
      if (!shot.result?.data) throw new Error(`No picture of ${t}: is the app running at ${base}?`);
      const file = path.join(outDir, `${t}.webp`);
      fs.writeFileSync(file, Buffer.from(shot.result.data, "base64"));
      console.log(`${path.relative(process.cwd(), file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
    ws.close();
  } finally {
    chrome.kill();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
