// src/middlewares/upload.js
import multer from 'multer';
import os from 'os';
import path from 'path';

/** Raise the per-file limit (adjust if you like). */
export const limits = { fileSize: 25 * 1024 * 1024 };

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, os.tmpdir()),
  filename: (_req, file, cb) => {
    // keep it safe for the FS
    const safe = path.basename(file.originalname).replace(/[^a-zA-Z0-9_.-]/g, '_');
    cb(null, `${Date.now()}_${safe}`);
  },
});

function pdfOnly(_req, file, cb) {
  const mt = (file.mimetype || '').toLowerCase();
  const ok =
    mt === 'application/pdf' ||
    file.originalname.toLowerCase().endsWith('.pdf'); // <— fixed endsWith
  cb(ok ? null : new Error('Only PDF files are allowed'), ok);
}

/** Generic uploaders (any file type). */
export const uploadSingle    = multer({ storage, limits }).single('file');
export const uploadMulti     = multer({ storage, limits }).array('files', 12);

/** PDF-restricted uploaders. */
export const uploadPdfSingle = multer({ storage, limits, fileFilter: pdfOnly }).single('file');
export const uploadPdfMulti  = multer({ storage, limits, fileFilter: pdfOnly }).array('files', 12);