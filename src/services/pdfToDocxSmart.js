// src/services/pdfToDocxSmart.js
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { convertWithLibreOffice } from './libreoffice.js';
import { pdfToDocxPicture } from './pdfToDocxPicture.js';

export async function pdfToDocxSmart(pdfPath, mode = 'smart') {
  const tmpOut = path.join(
    await fs.mkdtemp(path.join(os.tmpdir(), 'pdfdocx-')),
    path.basename(pdfPath).replace(/\.pdf$/i, '') + '.docx'
  );

  if (mode === 'picture') {
    return await pdfToDocxPicture(pdfPath, tmpOut);
  }

  if (mode === 'editable') {
    return await convertWithLibreOffice(pdfPath, 'docx', ['--infilter=writer_pdf_import']);
  }

  // smart: try LO, fallback to picture if file looks suspiciously small
  try {
    const loOut = await convertWithLibreOffice(pdfPath, 'docx', ['--infilter=writer_pdf_import']);
    const stat = await fs.stat(loOut);
    if (stat.size < 60 * 1024) {
      // tiny output is often a blank shell on iOS
      return await pdfToDocxPicture(pdfPath, tmpOut);
    }
    return loOut;
  } catch {
    return await pdfToDocxPicture(pdfPath, tmpOut);
  }
}