// src/services/pdfText.js
import { spawn } from 'child_process';
import os from 'os';
import path from 'path';

function runPdftotext(pdfPath, txtPath) {
  return new Promise((resolve, reject) => {
    // -layout keeps spacing closer to the original
    const p = spawn('pdftotext', ['-layout', pdfPath, txtPath]);
    let stderr = '';
    p.stderr.on('data', d => (stderr += d.toString()));
    p.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr || `pdftotext exited with code ${code}`));
    });
  });
}

/**
 * Convert a PDF file to a TXT file using Poppler's pdftotext.
 * Returns the absolute path to the generated .txt in the temp dir.
 */
export async function pdfToTxt(inputPath) {
  const outPath = path.join(
    os.tmpdir(),
    path.basename(inputPath, path.extname(inputPath)) + '.txt'
  );
  await runPdftotext(inputPath, outPath);
  return outPath;
}
