import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import ConfirmActionDialog from '../ConfirmActionDialog.vue';

const stubs = {
  AlertDialog: {
    props: ['open'],
    template: '<div v-if="open" data-testid="dialog"><slot /></div>',
  },
  AlertDialogAction: {
    emits: ['click'],
    props: ['disabled', 'variant'],
    template:
      '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  AlertDialogCancel: {
    emits: ['click'],
    props: ['disabled'],
    template:
      '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  AlertDialogContent: { template: '<div><slot /></div>' },
  AlertDialogDescription: { template: '<p><slot /></p>' },
  AlertDialogFooter: { template: '<div><slot /></div>' },
  AlertDialogHeader: { template: '<div><slot /></div>' },
  AlertDialogTitle: { template: '<h2><slot /></h2>' },
};

describe('confirm action dialog', () => {
  it('renders copy and emits confirm on action click', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      global: { stubs },
      props: {
        cancelText: 'Cancel',
        confirmText: 'Revoke',
        description: 'This cannot be undone.',
        open: true,
        title: 'Revoke token?',
      },
    });
    expect(wrapper.text()).toContain('Revoke token?');
    expect(wrapper.text()).toContain('This cannot be undone.');
    await wrapper.get('[data-testid="confirm-dialog-action"]').trigger('click');
    expect(wrapper.emitted('confirm')).toHaveLength(1);
  });

  it('blocks confirm until confirmMatch input equals target value', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      global: { stubs },
      props: {
        cancelText: 'Cancel',
        confirmMatch: 'my-workspace',
        confirmMatchLabel: 'Type slug',
        confirmMatchMismatch: 'Slug does not match',
        confirmText: 'Delete',
        open: true,
        title: 'Delete workspace?',
      },
    });

    await wrapper.get('[data-testid="confirm-dialog-action"]').trigger('click');
    expect(wrapper.emitted('confirm')).toBeUndefined();
    expect(wrapper.text()).toContain('Slug does not match');

    await wrapper
      .get('[data-testid="confirm-dialog-match-input"]')
      .setValue('my-workspace');
    await wrapper.get('[data-testid="confirm-dialog-action"]').trigger('click');
    expect(wrapper.emitted('confirm')).toHaveLength(1);
  });

  it('resets confirmMatch input when reopened', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      global: { stubs },
      props: {
        cancelText: 'Cancel',
        confirmMatch: 'alpha',
        confirmMatchMismatch: 'Mismatch',
        confirmText: 'Delete',
        open: true,
        title: 'Delete?',
      },
    });
    await wrapper
      .get('[data-testid="confirm-dialog-match-input"]')
      .setValue('wrong');
    await wrapper.setProps({ open: false });
    await wrapper.setProps({ open: true });
    expect(
      (
        wrapper.get('[data-testid="confirm-dialog-match-input"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('');
  });
});
