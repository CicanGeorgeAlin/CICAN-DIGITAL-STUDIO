import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const source = join(process.cwd(), "products/small-business-clarity-kit/index.html");
const out = join(process.cwd(), "build/review");
await mkdir(out, { recursive: true });
const html = await readFile(source, "utf8");
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

const files = [];
for (const edition of ["A4", "US-Letter"]) {
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.evaluate(async (paper) => {
    document.body.classList.toggle("letter", paper === "US-Letter");
    await document.fonts.ready;
  }, edition);
  const filename = `CICAN-Small-Business-Clarity-Kit-${edition}.pdf`;
  const path = join(out, filename);
  await page.pdf({
    path,
    format: edition === "A4" ? "A4" : "Letter",
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: false,
    margin: { top: "0", right: "0", bottom: "0", left: "0" }
  });
  const info = execFileSync("pdfinfo", [path], { encoding: "utf8" });
  const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0);
  const size = Number(info.match(/^Page size:\s+([\d.]+) x ([\d.]+)/m)?.[1] ?? 0);
  if (pages !== 12) throw new Error(`${edition}: expected 12 pages, got ${pages}`);
  const expectedWidth = edition === "A4" ? 595 : 612;
  if (Math.abs(size - expectedWidth) > 2) throw new Error(`${edition}: unexpected page width ${size} pt`);
  const bytes = await readFile(path);
  files.push({
    filename,
    bytes: bytes.length,
    pages,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    page_size_check: "passed"
  });
}
await browser.close();
const manifest = {
  project: "CICAN DIGITAL STUDIO",
  product: "The Small Business Clarity Kit",
  status: "automated review export; not approved for commercial sale",
  generated_at: new Date().toISOString(),
  files,
  checks: {
    browser_pdf_export: "passed",
    expected_page_count: "passed",
    approximate_page_width: "passed",
    physical_print_test: "not performed",
    "final proofreading": "still required",
    commercial_release_approved: false
  }
};
await writeFile(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
execFileSync("zip", ["-j", join(out, "CICAN-Small-Business-Clarity-Kit-Review.zip"),
  ...files.map(f => join(out, f.filename)), join(out, "manifest.json")]);
console.log(JSON.stringify(manifest, null, 2));
