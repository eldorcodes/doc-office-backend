// src/services/pdfToDocx.js
import path from "path";
import os from "os";
import fs from "fs-extra";
import { execa } from "execa";
import { Document, Packer, Paragraph, ImageRun, AlignmentType } from "docx";
import { convertWithLibreOffice } from "./libreoffice.js";
import { pdfToDocxText } from "./pdfToDocxText.js";

/** Natural sort (p1.png, p2.png, ... p10.png) */
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true });

// Check if a binary exists (used for pdftoppm fallback)
async function hasBinary(bin) {
  try {
    await execa(process.platform === "win32" ? "where" : "which", [bin]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a DOCX made of page images (last-resort fallback).
 * Requires `pdftoppm` (poppler-utils).
 */
async function rasterPdfToDocx(pdfPath, outPath, dpi = 200) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ppm-"));
  try {
    const prefix = path.join(tmp, "p");
    await execa("pdftoppm", ["-r", String(dpi), "-png", pdfPath, prefix]);

    const files = (await fs.readdir(tmp))
      .filter((f) => f.endsWith(".png"))
      .sort(nat);

    const doc = new Document({ sections: [] });
    const PAGE_W = 8.27; // A4 width in inches
    const PAGE_H = 11.69; // A4 height in inches
    const MARGIN = 0.5;
    const usableW = PAGE_W - MARGIN * 2;

    for (const f of files) {
      const buf = await fs.readFile(path.join(tmp, f));
      doc.addSection({
        properties: {
          page: {
            margin: {
              top: MARGIN * 1440,
              bottom: MARGIN * 1440,
              left: MARGIN * 1440,
              right: MARGIN * 1440,
            },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                data: buf,
                transformation: {
                  width: Math.round(usableW * 96),
                  height: Math.round((PAGE_H - MARGIN * 2) * 96),
                },
              }),
            ],
          }),
        ],
      });
    }

    const buffer = await Packer.toBuffer(doc);
    await fs.outputFile(outPath, buffer);
  } finally {
    await fs.remove(tmp).catch(() => {});
  }
}

/**
 * Smart PDF → DOCX:
 * 1) TEXT-FIRST (pdf-parse + docx): maximally compatible on macOS/iOS/Windows
 * 2) LibreOffice (good fidelity when available)
 * 3) Raster pages (pdftoppm) — last resort; always renders
 *
 * Returns absolute path to output .docx
 */
export async function pdfToDocxSmart(pdfPath) {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdfdocx-"));
  const base = path.basename(pdfPath).replace(/\.pdf$/i, "") || "document";
  const finalPath = path.join(outDir, `${base}.docx`);

  // 1) Try TEXT-FIRST (fixes "blank on Mac")
  try {
    const { outPath: textDocxPath, hadText } = await pdfToDocxText(
      pdfPath,
      base
    );
    // If we got any text, this is our best, most compatible output.
    if (hadText) {
      await fs.move(textDocxPath, finalPath);
      return finalPath;
    }
    // If no text (likely scanned), keep going — LO may still recover something.
    await fs.remove(textDocxPath).catch(() => {});
  } catch {
    // ignore; proceed to LO
  }

  // 2) Try LibreOffice
  try {
    const loPath = await convertWithLibreOffice(
      pdfPath,
      "docx",
      ["--infilter=writer_pdf_import"]
    );
    const stat = await fs.stat(loPath);
    // Heuristic: > 10 KB to avoid "empty" outputs
    if (stat.size > 10 * 1024) {
      await fs.move(loPath, finalPath);
      return finalPath;
    }
    await fs.remove(loPath).catch(() => {});
  } catch {
    // ignore and fallback
  }

  // 3) Raster fallback if pdftoppm exists
  if (await hasBinary("pdftoppm")) {
    await rasterPdfToDocx(pdfPath, finalPath);
    return finalPath;
  }

  // If we get here, no LO and no pdftoppm and the PDF had no text.
  // Produce a small DOCX that explains the situation (never blank).
  const { outPath: infoDocxPath } = await pdfToDocxText(
    pdfPath,
    `${base} (No Text Detected)`
  );
  await fs.move(infoDocxPath, finalPath);
  return finalPath;
}