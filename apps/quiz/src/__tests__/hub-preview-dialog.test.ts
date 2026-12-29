import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import HubPackPreviewDialog from '../components/hub/HubPackPreviewDialog.vue';

describe('hub pack preview dialog', () => {
  it('pins header/footer outside the scrollable body and renders lessons plus code snippets', () => {
    const wrapper = mount(HubPackPreviewDialog, {
      global: {
        stubs: {
          Dialog: { template: '<div><slot /></div>' },
          DialogContent: {
            template: '<div data-testid="dialog-content"><slot /></div>',
          },
          DialogDescription: { template: '<p><slot /></p>' },
          DialogFooter: {
            template: '<div data-testid="dialog-footer"><slot /></div>',
          },
          DialogHeader: {
            template: '<div data-testid="dialog-header"><slot /></div>',
          },
          DialogTitle: { template: '<h2><slot /></h2>' },
        },
      },
      props: {
        actionLabel: 'Download',
        detail: {
          category: 'backend',
          description: 'Node.js production pack.',
          difficulty: 'medium',
          id: 'nodejs-deep-dive-vi',
          language: 'vi',
          lessons: [
            { id: 'l-1', title: 'Runtime & `libuv` Event Loop' },
            { id: 'l-2', title: 'Modules: CJS vs ESM' },
            { id: 'l-3', title: '' },
          ],
          questions: [
            {
              mediaContent:
                'console.log("1");\nsetTimeout(() => console.log("2"), 0);',
              mediaType: 'code',
              options: ['1, 2', '2, 1'],
              question: 'What does `node` print?',
              trace: [{ line: 1, note: 'secret hint' }],
            },
          ],
          title: 'Node.js: Event Loop',
          version: 1,
        },
        error: null,
        installing: false,
        isInstalled: false,
        loading: false,
        logo: null,
        open: true,
        packState: 'available',
        summary: {
          category: 'backend',
          description: 'Node.js production pack.',
          difficulty: 'medium',
          id: 'nodejs-deep-dive-vi',
          language: 'vi',
          questionCount: 36,
          tags: ['nodejs'],
          title: 'Node.js: Event Loop',
          updatedAt: '2026-12-28T00:00:00Z',
          version: 1,
        },
      },
    });

    const contentClasses = wrapper
      .get('[data-testid="dialog-content"]')
      .classes();
    expect(contentClasses).toContain('flex');
    expect(contentClasses).toContain('flex-col');
    expect(contentClasses).toContain('overflow-hidden');

    const body = wrapper.get('[data-testid="hub-preview-body"]');
    expect(body.classes()).toContain('overflow-y-auto');
    expect(body.classes()).toContain('min-h-0');

    expect(wrapper.get('[data-testid="dialog-header"]').classes()).toContain(
      'shrink-0',
    );
    expect(wrapper.get('[data-testid="dialog-footer"]').classes()).toContain(
      'shrink-0',
    );

    const lessons = wrapper.findAll('[data-testid="hub-preview-lessons"] li');
    expect(lessons).toHaveLength(2);
    expect(lessons[0]?.text()).toContain('Runtime & libuv Event Loop');
    expect(lessons[0]?.find('code').text()).toBe('libuv');

    const questions = wrapper.get('[data-testid="hub-preview-questions"]');
    expect(questions.text()).toContain('console.log("1");');
    expect(questions.text()).toContain(
      'setTimeout(() => console.log("2"), 0);',
    );
    expect(questions.text()).not.toContain('secret hint');
  });
});
