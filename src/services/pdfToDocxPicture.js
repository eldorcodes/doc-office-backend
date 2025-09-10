// src/services/pdfToDocxPicture.js
import { execa } from 'execa';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { Document, Packer, Paragraph, ImageRun } from 'docx';

const PX_PER_INCH = 96;
const EMU_PER_INCH = 914400;
const TWIPS_PER_INCH = 1440;

function pxToEmu(px) {
  return Math.round((px / PX_PER_INCH) * EMU_PER_INCH);
}

// Build a DOCX where each page is a full-page image
export async function pdfToDocxPicture(pdfPath, outPath) {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pdfdocx-'));
  const stem = path.join(workDir, 'page');

  try {
    // 1) Rasterize pages (poppler-utils)
    //   macOS: brew install poppler
    //   Ubuntu: apt-get install poppler-utils
    await execa('pdftoppm', ['-r', '200', '-png', pdfPath, stem]);

    const pngs = (await fs.readdir(workDir))
      .filter((f) => f.startsWith('page-') || f.startsWith('page'))
      .filter((f) => f.endsWith('.png'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (pngs.length === 0) {
      throw new Error('pdftoppm produced no images');
    }

    // 2) Create DOCX
    // Use US Letter; adjust if you prefer A4
    const pageWidthTwips = 8.5 * TWIPS_PER_INCH;
    const pageHeightTwips = 11 * TWIPS_PER_INCH;
    const marginTwips = 540; // 0.375"

    const doc = new Document({
      sections: [],
    });

    for (const png of pngs) {
      const imgPath = path.join(workDir, png);
      const buf = await fs.readFile(imgPath);

      // Fit image to content width
      // (We don't know real PDF page size here; just scale to width)
      // Let the docx-lib scale by pixel dimensions
      // so we set width to page content width in pixels
      const contentWidthInches = (pageWidthTwips - marginTwips * 2) / TWIPS_PER_INCH;
      const widthEmu = Math.round(contentWidthInches * EMU_PER_INCH);

      const image = new ImageRun({
        data: buf,
        transformation: {
          // Give width in EMUs; height auto-kept by docx lib based on image aspect
          width: widthEmu,
          height: undefined,
        },
      });

      doc.addSection({
        properties: {
          page: {
            size: { width: pageWidthTwips, height: pageHeightTwips },
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        children: [new Paragraph({ children: [image] })],
      });
    }

    const buffer = await Packer.toBuffer(doc);
    await fs.outputFile(outPath, buffer);
    return outPath;
  } finally {
    await fs.remove(workDir).catch(() => {});
  }
}