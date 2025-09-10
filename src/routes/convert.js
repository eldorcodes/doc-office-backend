// src/routes/convert.js
import { Router } from 'express';
import fs from 'fs-extra';
import path from 'path';
import mime from 'mime-types';
import { uploadSingle, uploadPdfSingle } from '../middlewares/upload.js';
import { convertWithLibreOffice } from '../services/libreoffice.js';
import { pdfToTxt } from '../services/pdfText.js';
import { txtToPdf } from '../services/txtToPdf.js';

const router = Router();

function sanitizeFilename(name = 'file') {
  const base = path.basename(name).replace(/[^a-zA-Z0-9_. -]/g, '_').trim() || 'file';
  return base;
}
async function sendDownload(res, filePath, downloadName) {
  const ct = mime.lookup(filePath) || 'application/octet-stream';
  res.setHeader('Content-Type', ct);
  res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  res.download(filePath, downloadName, async () => {
    await fs.remove(filePath).catch(() => {});
  });
}

// DOCX → PDF (unchanged)
router.post('/docx-to-pdf', uploadSingle, async (req, res) => {
  try {
    if (!req.file) return res.status(400).send('file required');
    const outPath = await convertWithLibreOffice(req.file.path, 'pdf');
    await fs.remove(req.file.path).catch(() => {});
    await sendDownload(res, outPath, sanitizeFilename(req.file.originalname) + '.pdf');
  } catch (e) {
    res.status(500).send(e.message);
  }
});

// PDF → DOCX  (now smart with fallback)
// optional ?mode=editable|picture|smart (default smart)
// routes/convert.js
import { pdfToDocxSmart } from '../services/pdfToDocx.js';

// PDF → DOCX (smart: LO → fallback)
router.post('/pdf-to-docx', uploadPdfSingle, async (req, res) => {
  try {
    if (!req.file) return res.status(400).send('file required');
    const outPath = await pdfToDocxSmart(req.file.path);
    await fs.remove(req.file.path).catch(() => {});
    await sendDownload(res, outPath,
      sanitizeFilename(req.file.originalname).replace(/\.pdf$/i, '') + '.docx'
    );
  } catch (e) {
    res.status(500).send(e.message);
  }
});

// PDF → TXT (unchanged)
router.post('/pdf-to-txt', uploadPdfSingle, async (req, res) => {
  try {
    if (!req.file) return res.status(400).send('file required');
    const outPath = await pdfToTxt(req.file.path);
    await fs.remove(req.file.path).catch(() => {});
    const base = sanitizeFilename(req.file.originalname).replace(/\.pdf$/i, '');
    await sendDownload(res, outPath, base + '.txt');
  } catch (e) {
    res.status(500).send(e.message);
  }
});

// TXT → PDF (unchanged)
router.post('/txt-to-pdf', uploadSingle, async (req, res) => {
  try {
    if (!req.file) return res.status(400).send('file required');
    const outPath = await txtToPdf(req.file.path);
    await fs.remove(req.file.path).catch(() => {});
    const base = sanitizeFilename(req.file.originalname).replace(/\.[^.]+$/, '');
    await sendDownload(res, outPath, base + '.pdf');
  } catch (e) {
    res.status(500).send(e.message);
  }
});

export default router;