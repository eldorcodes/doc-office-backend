// src/routes/edit.js
import { Router } from 'express';
import fs from 'fs-extra';
import multer from 'multer';
import { uploadPdfMulti, uploadPdfSingle, limits } from '../middlewares/upload.js';
import { merge, rotate, split, getPageCount } from '../services/pdfOps.js';

const router = Router();

async function sendPdf(res, path, name) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.sendFile(path, async () => { await fs.remove(path).catch(() => {}); });
}

function handleMulterError(err, res) {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res
      .status(413)
      .send(`File too large (limit ${Math.round(limits.fileSize / 1024 / 1024)}MB).`);
  }
  return res.status(400).send(err.message || 'Upload error');
}

router.post('/merge', (req, res) =>
  uploadPdfMulti(req, res, async (err) => {
    if (err) return handleMulterError(err, res);
    try {
      if (!req.files?.length) return res.status(400).send('files required');
      // Keep client order (no server sort)
      const out = await merge(req.files.map(f => f.path));
      for (const f of req.files) await fs.remove(f.path).catch(() => {});
      await sendPdf(res, out, 'merged.pdf');
    } catch (e) {
      res.status(500).send(e.message);
    }
  })
);

router.post('/rotate', (req, res) =>
  uploadPdfSingle(req, res, async (err) => {
    if (err) return handleMulterError(err, res);
    try {
      if (!req.file) return res.status(400).send('file required');
      const angle = parseInt(req.query.angle || req.body.angle || '90', 10);
      const out = await rotate(req.file.path, angle);
      await fs.remove(req.file.path).catch(() => {});
      await sendPdf(res, out, 'rotated.pdf');
    } catch (e) {
      res.status(500).send(e.message);
    }
  })
);

router.post('/split', (req, res) =>
  uploadPdfSingle(req, res, async (err) => {
    if (err) return handleMulterError(err, res);
    try {
      if (!req.file) return res.status(400).send('file required');
      const from = parseInt(req.query.from || req.body.from || '1', 10);
      const to   = parseInt(req.query.to   || req.body.to   || String(from), 10);
      const out = await split(req.file.path, from, to);
      await fs.remove(req.file.path).catch(() => {});
      await sendPdf(res, out, `split_${from}-${to}.pdf`);
    } catch (e) {
      res.status(500).send(e.message);
    }
  })
);

/** Optional: ask the server for page count to validate ranges client-side. */
router.post('/pages', (req, res) =>
  uploadPdfSingle(req, res, async (err) => {
    if (err) return handleMulterError(err, res);
    try {
      const n = await getPageCount(req.file.path);
      await fs.remove(req.file.path).catch(() => {});
      res.json({ pages: n });
    } catch (e) {
      res.status(500).send(e.message);
    }
  })
);

export default router;