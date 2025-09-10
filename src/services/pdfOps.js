// src/services/pdfOps.js
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { PDFDocument, degrees } from 'pdf-lib';

async function loadPdf(pathStr) {
  const buf = await fs.readFile(pathStr);
  return PDFDocument.load(buf);
}

export async function getPageCount(pathStr) {
  const pdf = await loadPdf(pathStr);
  return pdf.getPageCount();
}

export async function merge(paths) {
  const out = await PDFDocument.create();
  for (const p of paths) {
    const pdf = await loadPdf(p);
    const pages = await out.copyPages(pdf, pdf.getPageIndices());
    pages.forEach(pg => out.addPage(pg));
  }
  const bytes = await out.save();
  const outPath = path.join(os.tmpdir(), `merged_${Date.now()}.pdf`);
  await fs.writeFile(outPath, bytes);
  return outPath;
}

export async function rotate(pathStr, angle = 90) {
  const pdf = await loadPdf(pathStr);
  pdf.getPages().forEach(pg => pg.setRotation(degrees(angle)));
  const bytes = await pdf.save();
  const outPath = path.join(os.tmpdir(), `rotated_${Date.now()}.pdf`);
  await fs.writeFile(outPath, bytes);
  return outPath;
}

export async function split(pathStr, from = 1, to = 1) {
  const src = await loadPdf(pathStr);
  const total = src.getPageCount();

  // Normalize and clamp a 1-based range
  const start = Math.max(1, Math.min(from, to));
  const end   = Math.min(total, Math.max(from, to));

  // If nothing valid, return a tiny empty PDF instead of corrupt bytes
  if (start > end) {
    const empty = await PDFDocument.create();
    const bytes = await empty.save();
    const outEmpty = path.join(os.tmpdir(), `split_${Date.now()}_empty.pdf`);
    await fs.writeFile(outEmpty, bytes);
    return outEmpty;
  }

  const out = await PDFDocument.create();
  const zeroFrom = start - 1;
  const zeroTo   = end - 1;

  const pages = await out.copyPages(
    src,
    Array.from({ length: zeroTo - zeroFrom + 1 }, (_, i) => i + zeroFrom)
  );
  pages.forEach(pg => out.addPage(pg));

  const bytes = await out.save();
  const outPath = path.join(os.tmpdir(), `split_${Date.now()}_${start}-${end}.pdf`);
  await fs.writeFile(outPath, bytes);
  return outPath;
}