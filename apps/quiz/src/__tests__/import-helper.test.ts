import { validateQuizPack } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import sampleJsonRaw from '../../public/templates/quiz-sample.json?raw';
import {
  buildAiJsonPrompt,
  getSampleJsonUrl,
  previewImportContent,
  stripCodeFences,
} from '../utils/import-helper';

describe('quiz JSON import helper', () => {
  it('validates the hosted public/templates/quiz-sample.json fixture', () => {
    const parsed = JSON.parse(sampleJsonRaw) as Record<string, unknown>;
    const validated = validateQuizPack(parsed, {
      expectedId: 'quiz-sample-json',
    });
    expect(validated.questions).toHaveLength(3);
    expect(validated.questions[0]?.questionType).toBe('single');
    expect(validated.questions[1]?.questionType).toBe('multi');
    expect(validated.questions[1]?.correctIndices).toEqual([0, 1, 3]);
    expect(validated.questions[2]?.mediaType).toBe('code');
    expect(validated.questions[2]?.trace).toHaveLength(1);
  });

  it('strips markdown json code fences pasted from AI chats', () => {
    expect(stripCodeFences('```JSON\n[{"question":"Q"}]\n```')).toBe(
      '[{"question":"Q"}]',
    );
    expect(stripCodeFences('  plain text  ')).toBe('plain text');
  });

  it('previews counts for quiz pack JSON, raw array JSON, and v1 backup JSON', () => {
    const packPreview = previewImportContent(
      `\`\`\`json\n${sampleJsonRaw}\n\`\`\``,
    );
    expect(packPreview.error).toBeNull();
    expect(packPreview.kind).toBe('pack');
    expect(packPreview.count).toBe(3);
    expect(packPreview.singleCount).toBe(2);
    expect(packPreview.multiCount).toBe(1);

    const parsedPack = JSON.parse(sampleJsonRaw) as { questions: unknown[] };
    const arrayPreview = previewImportContent(
      JSON.stringify(parsedPack.questions),
    );
    expect(arrayPreview.error).toBeNull();
    expect(arrayPreview.kind).toBe('array');
    expect(arrayPreview.count).toBe(3);

    const backupPreview = previewImportContent(
      JSON.stringify({
        attempts: [],
        packs: [],
        questions: [
          {
            correctIndices: [0],
            id: 'q1',
            options: ['A', 'B'],
            question: 'Q1?',
            quizId: 'qz1',
          },
        ],
        quizzes: [
          {
            category: 'general',
            createdAt: '',
            description: '',
            difficulty: 'easy',
            id: 'qz1',
            source: 'local',
            title: 'Backup Quiz',
            updatedAt: '',
          },
        ],
        responses: [],
        version: 1,
      }),
    );
    expect(backupPreview.error).toBeNull();
    expect(backupPreview.kind).toBe('backup');
    expect(backupPreview.count).toBe(1);

    const bad = previewImportContent('Question,Option 1,Option 2\nQ,A,B');
    expect(bad.count).toBe(0);
    expect(bad.error).toBeTruthy();
  });

  it('builds a clean AI JSON prompt including the sample JSON URL', () => {
    const url = getSampleJsonUrl('https://quiz.tuquet.com');
    expect(url).toBe('https://quiz.tuquet.com/templates/quiz-sample.json');

    const promptVi = buildAiJsonPrompt({
      count: 20,
      difficulty: 'mixed',
      language: 'vi',
      sampleUrl: url,
      topic: 'Redis Streams',
    });
    expect(promptVi).toContain(url);
    expect(promptVi).toContain('20');
    expect(promptVi).toContain('Redis Streams');
    expect(promptVi).toContain('correctIndices');

    const promptEn = buildAiJsonPrompt({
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
