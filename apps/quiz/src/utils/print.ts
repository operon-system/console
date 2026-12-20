import type { QuizDetailRecord } from '@operon/quiz-core';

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
  shuffleOptions: boolean;
  shuffleQuestions: boolean;
  startingCode: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function letter(idx: number): string {
  return String.fromCodePoint(65 + idx);
}

/** Builds a self-contained A4 printable HTML document with 1..N seeded exam codes and optional answer key. */
export function buildWorksheetHtml(
  quiz: QuizDetailRecord,
  options: PrintWorksheetOptions,
): string {
  const safeTitle = escapeHtml(quiz.title);
  const safeDesc = quiz.description ? escapeHtml(quiz.description) : '';
  const codeCount = Math.min(Math.max(1, Math.round(options.codeCount)), 4);
  const baseCode = Math.max(1, Math.round(options.startingCode || 101));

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
        const codeBlock =
          item.question.mediaType === 'code' && item.question.mediaContent
            ? `<pre class="code">${escapeHtml(item.question.mediaContent)}</pre>`
            : '';
        const optsHtml = displayOpts
          .map(
            (opt, oIdx) =>
              `<div class="opt"><span class="opt-l">${letter(oIdx)}.</span> ${escapeHtml(opt)}</div>`,
          )
          .join('');
        return `<div class="q-item">
          <div class="q-title"><strong>${idx + 1}.</strong> ${escapeHtml(item.question.question)}</div>
          ${codeBlock}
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
                ? letter(dispIdx)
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
                `<li><strong>${escapeHtml(item.question.question.slice(0, 72))}:</strong> ${escapeHtml(item.question.explanation)}</li>`,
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
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #111; font-size: 11pt; line-height: 1.45; margin: 0; padding: 12px; }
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
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.append(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow?.focus();
  setTimeout(() => {
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 150);
  return true;
}
