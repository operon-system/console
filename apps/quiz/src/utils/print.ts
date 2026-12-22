import type { QuizDetailRecord } from '@operon/quiz-core';

import { isSafeImageDataUrl } from '@operon/quiz-core';

import { optionLetter } from './constants';
import { parseInlineCode } from './inline-code';
import { buildPlaySession } from './session';

export interface PrintWorksheetOptions {
  codeCount: number;
  count?: number;
  includeAnswerKey: boolean;
  includeExplanations: boolean;
  labels: {
    answerKey: string;
    className: string;
    date: string;
    examCode: string;
    explanation: string;
    fullName: string;
    score: string;
  };
  lang?: string;
  shuffleOptions: boolean;
  shuffleQuestions: boolean;
  startingCode: number;
}

const PRINT_FALLBACK_REMOVE_MS = 30_000;

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderInlineCodeHtml(raw: string): string {
  return parseInlineCode(raw)
    .map((seg) =>
      seg.code
        ? `<code class="inline-code">${escapeHtml(seg.text)}</code>`
        : escapeHtml(seg.text),
    )
    .join('');
}

function truncateCodePoints(text: string, maxCodePoints: number): string {
  return [...text].slice(0, maxCodePoints).join('');
}

/** Builds a self-contained A4 printable HTML document with 1..N seeded exam codes and optional answer key. */
export function buildWorksheetHtml(
  quiz: QuizDetailRecord,
  options: PrintWorksheetOptions,
): string {
  const safeTitle = escapeHtml(quiz.title);
  const safeDesc = quiz.description ? escapeHtml(quiz.description) : '';
  const safeLang = escapeHtml((options.lang ?? 'vi').trim() || 'vi');
  const rawCodeCount = Number.isFinite(options.codeCount)
    ? options.codeCount
    : 1;
  const codeCount = Math.min(Math.max(1, Math.round(rawCodeCount)), 4);
  const rawStartCode = Number.isFinite(options.startingCode)
    ? options.startingCode
    : 101;
  const baseCode = Math.max(1, Math.round(rawStartCode));

  const sections: string[] = [];
  const answerSheets: string[] = [];

  for (let c = 0; c < codeCount; c += 1) {
    const code = String(baseCode + c);
    const items = buildPlaySession(quiz.questions, {
      count: options.count,
      seed: code,
      shuffleOptions: options.shuffleOptions,
      shuffleQuestions: options.shuffleQuestions,
    });

    const qHtml = items
      .map((item, idx) => {
        const displayOpts = item.optionOrder.map(
          (origIdx) => item.question.options[origIdx] ?? '',
        );
        const twoCol =
          displayOpts.length >= 3 && displayOpts.every((o) => o.length <= 28);
        let mediaBlock = '';
        if (item.question.mediaType === 'code' && item.question.mediaContent) {
          mediaBlock = `<pre class="code">${escapeHtml(item.question.mediaContent)}</pre>`;
        } else if (
          item.question.mediaType === 'image_data' &&
          isSafeImageDataUrl(item.question.mediaContent)
        ) {
          mediaBlock = `<img class="q-img" src="${escapeHtml(item.question.mediaContent)}" alt="" />`;
        }
        const optsHtml = displayOpts
          .map(
            (opt, oIdx) =>
              `<div class="opt"><span class="opt-l">${optionLetter(oIdx)}.</span> ${renderInlineCodeHtml(opt)}</div>`,
          )
          .join('');
        return `<div class="q-item">
          <div class="q-title"><strong>${idx + 1}.</strong> ${renderInlineCodeHtml(item.question.question)}</div>
          ${mediaBlock}
          <div class="opts ${twoCol ? 'two-col' : ''}">${optsHtml}</div>
        </div>`;
      })
      .join('');

    sections.push(`
      <section class="sheet ${c > 0 ? 'page-break' : ''}">
        <header class="sheet-header">
          <div>
            <h1>${safeTitle}</h1>
            ${safeDesc ? `<p class="desc">${safeDesc}</p>` : ''}
          </div>
          <div class="code-box">${escapeHtml(options.labels.examCode)}: <strong>${code}</strong></div>
        </header>
        <div class="meta-row">
          <span>${escapeHtml(options.labels.fullName)}: ___________________________</span>
          <span>${escapeHtml(options.labels.className)}: _________</span>
          <span>${escapeHtml(options.labels.date)}: ___/___/_____</span>
          <span>${escapeHtml(options.labels.score)}: _____/${items.length}</span>
        </div>
        <div class="questions">${qHtml}</div>
      </section>
    `);

    if (options.includeAnswerKey) {
      const cells = items
        .map((item, idx) => {
          const correctLetters = item.optionOrder
            .map((origIdx, dispIdx) =>
              item.question.correctIndices.includes(origIdx)
                ? optionLetter(dispIdx)
                : '',
            )
            .filter(Boolean)
            .join(',');
          return `<div class="ans-cell"><span class="ans-n">${idx + 1}.</span> <strong>${correctLetters}</strong></div>`;
        })
        .join('');
      const expHtml = options.includeExplanations
        ? items
            .filter((item) => item.question.explanation.trim().length > 0)
            .map(
              (item) =>
                `<li><strong>${renderInlineCodeHtml(truncateCodePoints(item.question.question, 72))}:</strong> ${renderInlineCodeHtml(item.question.explanation)}</li>`,
            )
            .join('')
        : '';
      answerSheets.push(`
        <div class="ans-block">
          <h3>${safeTitle} — ${escapeHtml(options.labels.answerKey)} (${escapeHtml(options.labels.examCode)} ${code})</h3>
          <div class="ans-grid">${cells}</div>
          ${expHtml ? `<div class="exp-box"><h4>${escapeHtml(options.labels.explanation)}</h4><ul>${expHtml}</ul></div>` : ''}
        </div>
      `);
    }
  }

  const answersPage =
    options.includeAnswerKey && answerSheets.length > 0
      ? `<section class="sheet page-break">${answerSheets.join('')}</section>`
      : '';

  return `<!doctype html>
<html lang="${safeLang}">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
<title>${safeTitle}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif; color: #111; font-size: 11pt; line-height: 1.45; margin: 0; padding: 12px; }
  .sheet { max-width: 190mm; margin: 0 auto; }
  .page-break { page-break-before: always; break-before: page; margin-top: 24px; }
  .sheet-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1.5px solid #222; padding-bottom: 8px; margin-bottom: 10px; }
  h1 { font-size: 15pt; margin: 0; }
  .desc { margin: 3px 0 0; font-size: 9.5pt; color: #444; }
  .code-box { border: 1.5px solid #222; padding: 4px 10px; border-radius: 4px; font-size: 10.5pt; white-space: nowrap; }
  .meta-row { display: flex; flex-wrap: wrap; gap: 14px; font-size: 10pt; margin-bottom: 14px; }
  .q-item { break-inside: avoid; page-break-inside: avoid; margin-bottom: 10px; }
  .q-title { margin-bottom: 4px; }
  .code { background: #f4f4f5; border: 1px solid #ddd; border-radius: 4px; padding: 6px 8px; font-family: ui-monospace, Consolas, monospace; font-size: 9pt; white-space: pre-wrap; margin: 4px 0 6px; }
  .inline-code { background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 3px; padding: 0 3px; font-family: ui-monospace, Consolas, monospace; font-size: 0.92em; }
  .q-img { max-width: 100%; max-height: 80mm; object-fit: contain; display: block; margin: 4px 0 6px; }
  .opts { display: grid; grid-template-columns: 1fr; gap: 2px 16px; padding-left: 14px; }
  .opts.two-col { grid-template-columns: 1fr 1fr; }
  .opt-l { font-weight: 600; display: inline-block; min-width: 18px; }
  .ans-block { margin-bottom: 18px; break-inside: avoid; }
  .ans-block h3 { font-size: 12pt; margin: 0 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
  .ans-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px 10px; font-size: 10pt; }
  .ans-cell { border: 1px solid #e4e4e7; padding: 3px 6px; border-radius: 3px; }
  .exp-box { margin-top: 10px; font-size: 9.5pt; color: #333; }
  .exp-box h4 { margin: 0 0 4px; font-size: 10pt; }
  .exp-box ul { margin: 0; padding-left: 18px; }
  .exp-box li { margin-bottom: 3px; }
  @media print { body { padding: 0; } .page-break { margin-top: 0; } }
</style>
</head>
<body>${sections.join('')}${answersPage}</body>
</html>`;
}

export function openPrintWorksheet(
  quiz: QuizDetailRecord,
  options: PrintWorksheetOptions,
): boolean {
  const html = buildWorksheetHtml(quiz, options);
  const iframe = document.createElement('iframe');
  // Without allow-scripts, scripts cannot execute or weaken the sandbox.
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.append(iframe);
  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    return false;
  }

  let removed = false;
  let fallbackTimer: null | ReturnType<typeof setTimeout> = null;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    win.removeEventListener('afterprint', cleanup);
    iframe.remove();
  };

  win.addEventListener('afterprint', cleanup, { once: true });
  doc.open();
  doc.write(html);
  doc.close();
  win.focus();
  setTimeout(() => {
    win.print();
    fallbackTimer = setTimeout(cleanup, PRINT_FALLBACK_REMOVE_MS);
  }, 150);
  return true;
}
