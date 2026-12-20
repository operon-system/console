import { parseQuizCsvQuestions } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import sampleCsvRaw from '../../public/templates/quiz-sample.csv?raw';
import {
  buildAiCsvPrompt,
  detectImportFormat,
  getSampleCsvUrl,
  previewImportContent,
  stripCodeFences,
} from '../utils/import-helper';

describe('quiz import helper', () => {
  it('validates the hosted public/templates/quiz-sample.csv fixture', () => {
    const questions = parseQuizCsvQuestions(sampleCsvRaw);
    expect(questions).toHaveLength(3);
    expect(questions[0]?.questionType).toBe('single');
    expect(questions[1]?.questionType).toBe('multi');
    expect(questions[1]?.correctIndices).toEqual([0, 2]);
    expect(questions[2]?.mediaType).toBe('code');
  });

  it('strips markdown code fences pasted from AI chats', () => {
    expect(stripCodeFences('```csv\nQuestion Text,Option 1\nHi,A\n```')).toBe(
      'Question Text,Option 1\nHi,A',
    );
    expect(stripCodeFences('```JSON\n[{"question":"Q"}]\n```')).toBe(
      '[{"question":"Q"}]',
    );
    expect(stripCodeFences('  plain text  ')).toBe('plain text');
  });

  it('detects CSV vs JSON formats reliably', () => {
    expect(detectImportFormat('```json\n[{"question":"Q"}]\n```')).toBe('json');
    expect(
      detectImportFormat(
        '```csv\nQuestion Text,Question Type,Points,Option 1\nQ,single,1,A\n```',
      ),
    ).toBe('csv');
    expect(detectImportFormat('hello world')).toBeNull();
  });

  it('previews counts for valid CSV and reports row errors cleanly', () => {
    const ok = previewImportContent(
      `\`\`\`csv\n${sampleCsvRaw}\n\`\`\``,
      'csv',
    );
    expect(ok.error).toBeNull();
    expect(ok.count).toBe(3);
    expect(ok.singleCount).toBe(2);
    expect(ok.multiCount).toBe(1);
    expect(ok.sample).toHaveLength(3);

    const bad = previewImportContent(
      'Question Text,Option 1,Option 2\nOnly one,Yes,',
      'csv',
    );
    expect(bad.count).toBe(0);
    expect(bad.error).toContain('fewer than 2');
  });

  it('builds a clean AI CSV prompt including the sample URL and 1|3 rule', () => {
    const url = getSampleCsvUrl('https://quiz.tuquet.com');
    expect(url).toBe('https://quiz.tuquet.com/templates/quiz-sample.csv');

    const promptVi = buildAiCsvPrompt({
      count: 20,
      difficulty: 'mixed',
      language: 'vi',
      sampleUrl: url,
      topic: 'Toán lớp 9 - Đường tròn',
    });
    expect(promptVi).toContain(url);
    expect(promptVi).toContain('20');
    expect(promptVi).toContain('Toán lớp 9 - Đường tròn');
    expect(promptVi).toContain('1|3');

    const promptEn = buildAiCsvPrompt({
      count: 15,
      difficulty: 'hard',
      language: 'en',
      sampleUrl: url,
      topic: 'Rust Async',
    });
    expect(promptEn).toContain(url);
    expect(promptEn).toContain('15');
    expect(promptEn).toContain('Rust Async');
  });
});
