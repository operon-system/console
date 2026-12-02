import { createApp, h, nextTick } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import {
  CsvImportDialog,
  downloadCsv,
  escapeCsvCell,
  parseCsvPreview,
  toCsvString,
} from '../index';

describe('shared CSV utilities', () => {
  it('escapes commas, quotes, newlines, and serializes typed columns', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');

    const csv = toCsvString(
      [
        { id: '1', name: 'Alpha, One', tags: ['vip', 'us'] },
        { id: '2', name: 'Quote "B"', tags: [] },
      ],
      [
        { key: 'id' },
        { key: 'name' },
        {
          format: (val) => (Array.isArray(val) ? val.join('|') : ''),
          header: 'tags',
          key: 'tags',
        },
      ],
    );

    expect(csv).toBe(
      ['id,name,tags', '1,"Alpha, One",vip|us', '2,"Quote ""B""",'].join('\n'),
    );
  });

  it('strips UTF-8 BOM and parses quoted multi-line preview rows', () => {
    const raw =
      '\uFEFFid,name,notes\r\np1,"Profile, 1","Line 1\nLine 2"\r\np2,Profile 2,ok';
    const preview = parseCsvPreview(raw);

    expect(preview.error).toBeUndefined();
    expect(preview.headers).toEqual(['id', 'name', 'notes']);
    expect(preview.totalRows).toBe(2);
    expect(preview.previewRows[0]).toEqual([
      'p1',
      'Profile, 1',
      'Line 1\nLine 2',
    ]);
  });

  it('reports unterminated quotes cleanly', () => {
    const preview = parseCsvPreview('id,name\np1,"unterminated');
    expect(preview.error).toBe('Unterminated quoted CSV field');
  });

  it('triggers UTF-8 BOM CSV blob download via shared download helper', () => {
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-csv');
    const revokeSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    downloadCsv({
      columns: [{ key: 'id' }, { key: 'name' }],
      filename: 'test.csv',
      rows: [{ id: '1', name: 'Hồ sơ' }],
    });

    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    const blobArg = createUrlSpy.mock.calls[0]?.[0] as Blob;
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toContain('text/csv');

    createUrlSpy.mockRestore();
    revokeSpy.mockRestore();
  });
});

describe('csv import dialog', () => {
  it('loads sample, validates required columns, submits via callback, and renders row errors', async () => {
    const onImport = vi.fn().mockResolvedValue({
      errors: [{ reason: 'missing name', row: 3 }],
      imported: 1,
      skipped: 1,
    });

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(CsvImportDialog, {
          description: 'Import browser profiles',
          onImport,
          open: true,
          requiredColumns: ['name'],
          sampleCsv: 'id,name\np1,Profile 1\n,Missing Name',
          title: 'Import Profiles',
        }),
    });
    app.mount(host);
    await nextTick();

    const textarea = document.body.querySelector('textarea');
    expect(textarea).not.toBeNull();
    if (!textarea) return;

    // Missing required column disables submit and shows inline warning
    textarea.value = 'id,title\np1,No Name Column';
    textarea.dispatchEvent(new Event('input'));
    await nextTick();
    expect(document.body.textContent).toContain('common.csv.missingColumns');
    const disabledImportBtn = [
      ...document.body.querySelectorAll<HTMLButtonElement>('button'),
    ].find((b) => b.textContent?.includes('common.csv.importAction'));
    expect(disabledImportBtn?.disabled).toBe(true);

    // Load sample enables submit and calls onImport
    const sampleBtn = [
      ...document.body.querySelectorAll<HTMLButtonElement>('button'),
    ].find((b) => b.textContent?.includes('common.csv.loadSample'));
    expect(sampleBtn).toBeDefined();
    sampleBtn?.click();
    await nextTick();

    const importBtn = [
      ...document.body.querySelectorAll<HTMLButtonElement>('button'),
    ].find((b) => b.textContent?.includes('common.csv.importAction'));
    expect(importBtn?.disabled).toBe(false);
    importBtn?.click();

    await Promise.resolve();
    await nextTick();
    await nextTick();

    expect(onImport).toHaveBeenCalledWith(
      'id,name\np1,Profile 1\n,Missing Name',
    );
    expect(document.body.textContent).toContain('Row 3: missing name');

    app.unmount();
    host.remove();
  });
});
