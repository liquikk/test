import './shim.mjs'; import fs from 'node:fs'; import { getDocument, GlobalWorkerOptions } from '../vendor/pdf.min.mjs'; import { toLines } from './invoice.mjs';
GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
export async function readPdf(file) { const d = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0, isEvalSupported: false }).promise, pages = []; for (let i = 1; i <= d.numPages; i++) pages.push((await (await d.getPage(i)).getTextContent()).items); return toLines(pages); }
