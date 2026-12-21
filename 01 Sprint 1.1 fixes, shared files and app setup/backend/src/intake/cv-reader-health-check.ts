// Test that the server can read a PDF
import PDFDocument from 'pdfkit';
import { CvAnalysisService } from './cv-file-reader.service';

// Makes a tiny PDF and tries to read it
let pending: Promise<{ ok: boolean; reason?: string }> | undefined;

// A tiny sample PDF for testing
function samplePdf(): Promise<Buffer> {
  return new Promise(resolve => {
    const doc = new PDFDocument();
    const parts: Buffer[] = [];

    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.text('CV reader check: this line is long enough to count as text. check@example.com');
    doc.end();
  });
}

// Try to read the sample PDF
async function run() {
  try {
    const { visibleText } = await new CvAnalysisService().analyse(await samplePdf(), 'check.pdf');

    return visibleText.includes('check@example.com') ? { ok: true } : { ok: false, reason: 'text not found' };
  } catch (error) {
    const { code, name } = error as { code?: string; name?: string };

    return { ok: false, reason: code ?? name ?? 'unknown error' };
  }
}

// Do the test only once each time the server starts
export function cvReaderCheck() {
  return (pending ??= run());
}
