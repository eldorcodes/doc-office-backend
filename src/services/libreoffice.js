// services/libreoffice.js
import path from 'path';
import os from 'os';
import fs from 'fs-extra';
import { execa } from 'execa';

function sofficePath() {
  if (process.env.SOFFICE_PATH) return process.env.SOFFICE_PATH;
  if (process.platform === 'darwin') {
    return '/Applications/LibreOffice.app/Contents/MacOS/soffice';
  }
  if (process.platform === 'win32') {
    return 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
  }
  return 'soffice';
}

function baseNoExt(p) {
  return path.basename(p, path.extname(p));
}

async function runSoffice(args, tmpHome) {
  const common = [
    '--headless',
    '--nologo',
    '--nofirststartwizard',
    '--nodefault',
    '--nolockcheck',
    '--norestore',
    // use a throwaway user profile (required for fully headless reliability)
    `-env:UserInstallation=file://${tmpHome}/lo-profile`,
  ];

  const cmd = sofficePath();
  const { stdout, stderr } = await execa(cmd, [...common, ...args], {
    env: { HOME: tmpHome }, // keeps LO happy on Unix
    stdio: 'pipe',
  });
  return { stdout, stderr };
}

/**
 * Convert a document using LibreOffice.
 * - PDF → DOCX uses a reliable two-step path: PDF --(writer_pdf_import)--> ODT → DOCX
 * - All other pairs are single-step (--convert-to)
 *
 * @param {string} inputPath absolute path to input file
 * @param {string} targetExt e.g. 'pdf' | 'docx' | 'odt'
 * @returns {Promise<string>} absolute path of the produced file
 */
export async function convertWithLibreOffice(inputPath, targetExt) {
  const target = targetExt.toLowerCase();
  const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'lo-'));
  const base = baseNoExt(inputPath);

  try {
    const isPdf = path.extname(inputPath).toLowerCase() === '.pdf';

    if (isPdf && target === 'docx') {
      // Step 1: PDF -> ODT (force Writer’s PDF import filter)
      await runSoffice(
        [
          '--infilter=writer_pdf_import',
          '--convert-to', 'odt',
          '--outdir', tmpOut,
          inputPath,
        ],
        tmpOut
      );

      const odtPath = path.join(tmpOut, `${base}.odt`);
      if (!(await fs.pathExists(odtPath))) {
        throw new Error(`Output not found after step1: ${odtPath}`);
      }

      // Step 2: ODT -> DOCX (explicit export filter)
      await runSoffice(
        [
          '--convert-to', 'docx:"MS Word 2007 XML"',
          '--outdir', tmpOut,
          odtPath,
        ],
        tmpOut
      );
    } else {
      // Generic single-step conversion
      const targetArg = target === 'docx' ? 'docx:"MS Word 2007 XML"' : target;
      await runSoffice(
        ['--convert-to', targetArg, '--outdir', tmpOut, inputPath],
        tmpOut
      );
    }

    const outPath = path.join(tmpOut, `${base}.${target}`);
    if (!(await fs.pathExists(outPath))) {
      throw new Error(`Output not found: ${outPath}`);
    }
    return outPath;
  } catch (e) {
    const msg = (e.stderr || e.stdout || e.message || String(e)).toString();
    throw new Error(`LibreOffice failed: ${msg.slice(0, 1000)}`);
  }
}