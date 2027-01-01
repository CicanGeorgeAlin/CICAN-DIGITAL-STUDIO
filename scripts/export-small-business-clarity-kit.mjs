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
const readmeHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;color:#17201d;line-height:1.3;font-size:9.5pt}
h1{font-size:25pt;line-height:1.1;margin:0 0 5mm}h2{font-size:14pt;margin:4mm 0 1.5mm}
.brand{font-size:9pt;letter-spacing:2px;font-weight:bold;margin-bottom:12mm}
.note{background:#f3f5ef;padding:5mm;border-left:3px solid #d8f36a}
small{color:#64716a}
</style></head><body><div class="brand">CICAN DIGITAL STUDIO</div>
<h1>Thank you for choosing<br>The Small Business Clarity Kit</h1>
<p>This digital download is designed to help you organise your early business thinking with practical writing prompts.</p>
<h2>Files in this download</h2>
<ul><li>One 12-page A4 printable workbook PDF.</li><li>One 12-page US Letter printable workbook PDF.</li><li>This one-page customer guide.</li></ul>
<h2>Choose your paper edition</h2>
<p>Open the A4 edition for A4 paper or the US Letter edition for US Letter paper. Print at actual size or 100% where possible. In your print dialog, check the paper size and preview before printing. You can also use a PDF reader to write or annotate digitally, but this workbook is designed primarily for handwriting and is not a fillable form.</p>
<h2>What the workbook covers</h2>
<p>Idea definition, customer understanding, offer scope, value and evidence, alternatives, cost questions, visibility, a first 30-day learning cycle, decisions and weekly review.</p>
<div class="note"><strong>Important scope note</strong><br>This is an educational and organisational resource. It is not legal, tax, accounting, financial or other regulated professional advice. It does not calculate profit, tax, business viability or compliance. Verify important decisions with appropriate sources or qualified professionals.</div>
<h2>Personal-use licence</h2>
<p>Intended for the purchaser's personal use. Do not redistribute, resell, sublicense or publicly repost the files without written permission from CICAN DIGITAL STUDIO. This wording is a draft and must be reviewed before commercial release.</p>
<h2>Help</h2>
<p>For a missing or damaged file, contact <strong>george.cican@gmail.com</strong> and include your order reference in your message to the seller. Do not send payment-card details.</p>
<small>© CICAN DIGITAL STUDIO · Create once. Sell worldwide.</small></body></html>`;
await page.setContent(readmeHtml, { waitUntil: "networkidle" });
await page.pdf({
  path: join(out, "CICAN-Small-Business-Clarity-Kit-Read-Me.pdf"),
  format: "A4",
  printBackground: true,
  displayHeaderFooter: false,
  margin: { top: "0", right: "0", bottom: "0", left: "0" }
});
const readmePath = join(out, "CICAN-Small-Business-Clarity-Kit-Read-Me.pdf");
const readmeInfo = execFileSync("pdfinfo", [readmePath], { encoding: "utf8" });
const readmePages = Number(readmeInfo.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0);
if (readmePages !== 1) throw new Error(`Read-me: expected 1 page, got ${readmePages}`);
const readmeBytes = await readFile(readmePath);
files.push({
  filename: "CICAN-Small-Business-Clarity-Kit-Read-Me.pdf",
  bytes: readmeBytes.length,
  pages: readmePages,
  sha256: createHash("sha256").update(readmeBytes).digest("hex"),
  page_size_check: "A4"
});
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
