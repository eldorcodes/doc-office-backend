
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import PDFDocument from 'pdfkit';

export async function txtToPdf(inputPath) {
  const text = await fs.readFile(inputPath, 'utf8');
  const out = path.join(os.tmpdir(), path.basename(inputPath, path.extname(inputPath)) + '.pdf');
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 48 });
    const write = fs.createWriteStream(out);
    doc.pipe(write);
    doc.fontSize(12).text(text || '', { align: 'left' });
    doc.end();
    write.on('finish', resolve);
    write.on('error', reject);
  });
  return out;
}
