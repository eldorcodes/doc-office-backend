// src/services/pdfToDocxText.js
import fs from "fs-extra";
import path from "path";
import os from "os";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

/**
 * Safe loader for pdf-parse without triggering its index.js side effects.
 * We import the library file directly and only when needed.
 */
async function parsePdf(buffer) {
  // Try the library path first (no side effects)
  try {
    const mod = await import("pdf-parse/lib/pdf-parse.js");
    const pdf = mod.default || mod;
    return await pdf(buffer);
  } catch (e1) {
    // Fallback to default entry (some environments only expose this),
    // but this can have side effects in certain versions.
    const mod2 = await import("pdf-parse");
    const pdf2 = mod2.default || mod2;
    return await pdf2(buffer);
  }
}

/**
 * Convert a PDF at pdfPath into a DOCX with real, selectable text.
 * Returns { outPath, hadText }.
 *
 * If the PDF has no extractable text (e.g., scanned), we still create a
 * DOCX with an explanatory note so it never looks "blank".
 */
export async function pdfToDocxText(pdfPath, title = "Converted Document") {
  const pdfBuf = await fs.readFile(pdfPath);

  let rawText = "";
  try {
    const data = await parsePdf(pdfBuf); // ← safe, lazy import
    rawText = (data?.text || "").replace(/\r/g, "");
  } catch (err) {
    // If parsing fails, we still emit a non-blank DOCX
    rawText = "";
  }

  const sections = [];
  const children = [];

  // Title
  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      children: [new TextRun(title)],
    }),
    new Paragraph({ text: "" })
  );

  if (!rawText.trim()) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text:
              "This PDF appears to contain little or no extractable text (it might be a scanned image).",
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun(
            "Tip: Re-export the PDF with selectable text or run OCR before converting."
          ),
        ],
      })
    );
  } else {
    const paragraphs = rawText
      .split(/\n{2,}/g)
      .map((blk) => blk.trim())
      .filter(Boolean);

    for (const p of paragraphs) {
      const lines = p.split(/\n/g);
      const runs = [];
      lines.forEach((line, idx) => {
        runs.push(new TextRun(line));
        if (idx < lines.length - 1) runs.push(new TextRun({ break: 1 }));
      });

      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 120 },
          children: runs,
        })
      );
    }
  }

  sections.push({ properties: {}, children });

  const doc = new Document({
    creator: "doc-office-backend",
    title,
    description: "Converted from PDF to DOCX (text-based).",
    sections,
  });

  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdfdocx-text-"));
  const base = path.basename(pdfPath).replace(/\.pdf$/i, "") || "document";
  const outPath = path.join(outDir, `${base}.docx`);
  const buffer = await Packer.toBuffer(doc);
  await fs.outputFile(outPath, buffer);

  return { outPath, hadText: !!rawText.trim() };
}