import { downloadBlob } from './download';

export interface ScoreCardPayload {
  accuracyPct: number;
  dateLabel: string;
  labels: {
    accuracy: string;
    score: string;
    time: string;
  };
  maxScore: number;
  score: number;
  timeText: string;
  title: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitWithEllipsis(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 0) {
    chars.pop();
    const candidate = `${chars.join('').trimEnd()}\u2026`;
    if (ctx.measureText(candidate).width <= maxWidth) return candidate;
  }
  return '\u2026';
}

const CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/;

function splitLongCjkToken(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  token: string,
  maxWidth: number,
): string[] {
  const chunks: string[] = [];
  let acc = '';
  for (const ch of [...token]) {
    const candidate = `${acc}${ch}`;
    if (acc && ctx.measureText(candidate).width > maxWidth) {
      chunks.push(acc);
      acc = ch;
    } else {
      acc = candidate;
    }
  }
  if (acc) chunks.push(acc);
  return chunks;
}

export function wrapText(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (maxLines <= 0) return [];
  const trimmed = text.trim();
  if (!trimmed) return [];
  const rawWords = trimmed.split(/\s+/);
  const words = rawWords.flatMap((word) =>
    CJK_RE.test(word) && ctx.measureText(word).width > maxWidth
      ? splitLongCjkToken(ctx, word, maxWidth)
      : [word],
  );
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const sep =
      current && CJK_RE.test(current.slice(-1)) && CJK_RE.test(word[0] ?? '')
        ? ''
        : ' ';
    const candidate = current ? `${current}${sep}${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (lines.length === maxLines - 1) {
      lines.push(
        fitWithEllipsis(ctx, current ? `${current}\u2026` : word, maxWidth),
      );
      return lines;
    }
    if (current) {
      lines.push(current);
      current = word;
    } else {
      lines.push(fitWithEllipsis(ctx, word, maxWidth));
      current = '';
    }
  }

  if (current) {
    lines.push(
      ctx.measureText(current).width <= maxWidth
        ? current
        : fitWithEllipsis(ctx, current, maxWidth),
    );
  }
  return lines.slice(0, maxLines);
}

/** Renders a clean 1080x600 branded PNG score card for sharing in messaging apps. */
export async function renderScoreCardBlob(
  payload: ScoreCardPayload,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 1080, 600);
  bg.addColorStop(0, '#09090b');
  bg.addColorStop(1, '#18181b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 600);

  // Subtle card frame
  drawRoundedRect(ctx, 48, 48, 984, 504, 28);
  ctx.fillStyle = '#111114';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand badge
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Operon Quiz · quiz.tuquet.com', 96, 114);
  ctx.fillStyle = '#71717a';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(payload.dateLabel, 984, 114);
  ctx.textAlign = 'left';

  // Quiz title
  ctx.fillStyle = '#fafafa';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  const titleLines = wrapText(ctx, payload.title, 888, 2);
  let titleY = 186;
  for (const line of titleLines) {
    ctx.fillText(line, 96, titleY);
    titleY += 52;
  }

  // 3 stat boxes
  const boxes = [
    {
      accent: payload.accuracyPct >= 80 ? '#34d399' : '#fafafa',
      label: payload.labels.accuracy,
      value: `${payload.accuracyPct}%`,
    },
    {
      accent: '#fafafa',
      label: payload.labels.score,
      value: `${payload.score} / ${payload.maxScore}`,
    },
    {
      accent: '#fafafa',
      label: payload.labels.time,
      value: payload.timeText,
    },
  ];
  const boxW = 280;
  const gap = 24;
  const boxY = 316;
  for (const [idx, box] of boxes.entries()) {
    const bx = 96 + idx * (boxW + gap);
    drawRoundedRect(ctx, bx, boxY, boxW, 152, 20);
    ctx.fillStyle = '#18181b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(box.label, bx + 28, boxY + 52, boxW - 56);
    ctx.fillStyle = box.accent;
    ctx.font = '700 48px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(box.value, bx + 28, boxY + 114, boxW - 56);
  }

  // Footer note
  ctx.fillStyle = '#71717a';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('Offline practice · No login required', 96, 514);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode score card PNG.'));
    }, 'image/png');
  });
}

export async function shareOrDownloadScoreCard(
  payload: ScoreCardPayload,
): Promise<'cancelled' | 'downloaded' | 'shared'> {
  const blob = await renderScoreCardBlob(payload);
  const filename = 'operon-quiz-score.png';
  const file = new File([blob], filename, { type: 'image/png' });

  const nav = globalThis.navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  };
  if (
    typeof nav.share === 'function' &&
    typeof nav.canShare === 'function' &&
    nav.canShare({ files: [file] })
  ) {
    try {
      await nav.share({ files: [file], title: payload.title });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to download if OS share sheet fails.
    }
  }

  downloadBlob(filename, blob);
  return 'downloaded';
}
