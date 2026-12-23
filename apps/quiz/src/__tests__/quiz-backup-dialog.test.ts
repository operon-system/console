import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import QuizBackupDialog from '../components/QuizBackupDialog.vue';
import { MAX_BACKUP_BYTES } from '../data/backup';

const importAllQuizDataMock = vi.hoisted(() => vi.fn());
const installPackMock = vi.hoisted(() => vi.fn());
const exportAllQuizDataMock = vi.hoisted(() => vi.fn());

vi.mock('../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../stores/quiz', () => ({
  useQuizStore: () => ({
    exportAllQuizData: exportAllQuizDataMock,
    importAllQuizData: importAllQuizDataMock,
    installPack: installPackMock,
  }),
}));

function makeFile(content: string, name: string, type: string): File {
  const file = new File([content], name, { type });
  if (typeof file.text !== 'function') {
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(content),
    });
  }
  return file;
}

function mountDialog() {
  return mount(QuizBackupDialog, {
    global: {
      stubs: {
        Alert: { template: '<div data-test="alert"><slot /></div>' },
        AlertDescription: { template: '<div><slot /></div>' },
        Button: {
          emits: ['click'],
          props: ['disabled', 'type', 'variant'],
          template:
            '<button :disabled="disabled" :type="type || \'button\'" @click="$emit(\'click\', $event)"><slot /></button>',
        },
        Dialog: {
          props: ['open'],
          template: '<div v-if="open"><slot /></div>',
        },
        DialogContent: {
          template: '<div data-test="dialog-content"><slot /></div>',
        },
        DialogDescription: { template: '<p><slot /></p>' },
        DialogFooter: { template: '<div><slot /></div>' },
        DialogHeader: { template: '<div><slot /></div>' },
        DialogTitle: { template: '<h2><slot /></h2>' },
        Input: {
          emits: ['update:modelValue'],
          props: ['disabled', 'id', 'modelValue', 'placeholder', 'type'],
          template:
            '<input :id="id" :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        Spinner: { template: '<span />' },
      },
    },
    props: {
      open: true,
    },
  });
}

describe('quiz backup dialog drag & drop', () => {
  beforeEach(() => {
    importAllQuizDataMock.mockReset();
    installPackMock.mockReset();
    exportAllQuizDataMock.mockReset();
    importAllQuizDataMock.mockResolvedValue({ questions: 60, quizzes: 1 });
    installPackMock.mockResolvedValue({ quizId: 'quiz_pack_sql', version: 1 });
  });

  it('installs a dropped standalone quiz pack JSON and strips question_count', async () => {
    const wrapper = mountDialog();
    const packPayload = {
      category: 'database',
      difficulty: 'hard',
      id: 'sql-deep-dive-vi',
      language: 'vi',
      logo: '',
      published: false,
      question_count: 1,
      questions: [
        {
          correctIndices: [0],
          options: ['A', 'B'],
          question: 'SELECT 1?',
          questionType: 'single',
        },
      ],
      title: 'SQL Deep Dive',
    };
    const file = makeFile(
      JSON.stringify(packPayload),
      'sql-deep-dive-vi.json',
      'application/json',
    );

    await wrapper.get('[data-test="dialog-content"]').trigger('drop', {
      dataTransfer: { files: [file], types: ['Files'] },
    });
    await flushPromises();

    expect(importAllQuizDataMock).not.toHaveBeenCalled();
    expect(installPackMock).toHaveBeenCalledTimes(1);
    const installedArg = installPackMock.mock.calls[0]?.[0];
    expect(installedArg).toMatchObject({
      category: 'database',
      id: 'sql-deep-dive-vi',
      title: 'SQL Deep Dive',
      version: 1,
    });
    expect(installedArg).not.toHaveProperty('question_count');
    expect(installedArg).not.toHaveProperty('logo');
    expect(wrapper.emitted('notify')).toEqual([
      ['success', 'quiz.backupRestoredMsg'],
    ]);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it('restores a dropped JSON backup file and notifies success', async () => {
    const wrapper = mountDialog();
    const payload = { packs: [], questions: [], quizzes: [], version: 1 };
    const file = makeFile(
      JSON.stringify(payload),
      'backup.json',
      'application/json',
    );

    await wrapper.get('[data-test="dialog-content"]').trigger('drop', {
      dataTransfer: { files: [file], types: ['Files'] },
    });
    await flushPromises();

    expect(importAllQuizDataMock).toHaveBeenCalledTimes(1);
    expect(importAllQuizDataMock).toHaveBeenCalledWith(payload);
    expect(wrapper.emitted('notify')).toEqual([
      ['success', 'quiz.backupRestoredMsg'],
    ]);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it('rejects non-JSON dropped files without calling import', async () => {
    const wrapper = mountDialog();
    const file = makeFile('not json', 'photo.png', 'image/png');

    await wrapper.get('[data-test="dialog-content"]').trigger('drop', {
      dataTransfer: { files: [file], types: ['Files'] },
    });
    await flushPromises();

    expect(importAllQuizDataMock).not.toHaveBeenCalled();
    expect(wrapper.get('[data-test="alert"]').text()).toContain(
      'quiz.backupDropInvalidType',
    );
  });

  it('rejects oversized JSON backup files before reading them', async () => {
    const wrapper = mountDialog();
    const file = makeFile('{}', 'huge.json', 'application/json');
    Object.defineProperty(file, 'size', { value: MAX_BACKUP_BYTES + 1 });

    await wrapper.get('[data-test="dialog-content"]').trigger('drop', {
      dataTransfer: { files: [file], types: ['Files'] },
    });
    await flushPromises();

    expect(importAllQuizDataMock).not.toHaveBeenCalled();
    expect(wrapper.get('[data-test="alert"]').text()).toContain(
      'quiz.backupFileTooLarge',
    );
  });

  it('tracks nested dragenter/dragleave without flickering off early', async () => {
    const wrapper = mountDialog();
    const content = wrapper.get('[data-test="dialog-content"]');
    const dt = { types: ['Files'] };

    await content.trigger('dragenter', { dataTransfer: dt });
    expect(content.text()).toContain('quiz.backupDropActive');

    await content.trigger('dragenter', { dataTransfer: dt });
    await content.trigger('dragleave', { dataTransfer: dt });
    expect(content.text()).toContain('quiz.backupDropActive');

    await content.trigger('dragleave', { dataTransfer: dt });
    expect(content.text()).toContain('quiz.backupImportBtn');
  });

  it('opens the hidden file input when clicking the drop zone', async () => {
    const wrapper = mountDialog();
    const fileInput = wrapper.get('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput.element as HTMLInputElement, 'click');

    const dropZone = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('quiz.backupImportBtn'));
    expect(dropZone).toBeDefined();
    await dropZone?.trigger('click');

    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
