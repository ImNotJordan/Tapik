// Still pictures of the home page's showcase cards (public/home/<template>.webp).
//
// The home page shows one live card in the middle phone and three more in the
// drawer below it. The drawer phones show these pictures instead of building
// three more whole cards (their photos, fonts and markup) on first load; a card
// becomes live only when it's tapped into the middle (components/home/live-showcase.tsx).
//
// Re-run after changing one of these templates or its sample card:
//   1. npm run dev            (or npm run build && npm start)
//   2. node scripts/home-posters.mjs [http://localhost:3000]
// Needs Chrome (set CHROME_PATH if it isn't in the usual place) and Node 22+.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const IDS = ["keepsake", "landmark", "place-first", "dispatch"];
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const outDir = path.join(process.cwd(), "public", "home");
const chromePath =
  process.env.CHROME_PATH ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    linux: "google-chrome",
  }[process.platform];

const port = 9400 + Math.floor(Math.random() * 400);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tapik-posters-"));
const chrome = spawn(chromePath, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    await sleep(200);
    const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => null);
    page = targets?.find((t) => t.type === "page");
  }
  if (!page) throw new Error("Chrome didn't start. Set CHROME_PATH.");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await cmd("Page.enable");
  // The size the drawer phones lay a card out at (DevicePreview "phone"), entrance motion off.
  await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  fs.mkdirSync(outDir, { recursive: true });

  for (const t of IDS) {
    await cmd("Page.navigate", { url: `${base}/design/preview/${t}` });
    await sleep(6000); // photos and fonts
    const shot = await cmd("Page.captureScreenshot", { format: "webp", quality: 85 });
    if (!shot.result?.data) throw new Error(`No picture of ${t}: is the app running at ${base}?`);
    const file = path.join(outDir, `${t}.webp`);
    fs.writeFileSync(file, Buffer.from(shot.result.data, "base64"));
    console.log(`${path.relative(process.cwd(), file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
  }
  ws.close();
} finally {
  chrome.kill();
}
