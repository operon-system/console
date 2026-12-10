import { computed, createApp, h, nextTick, ref } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import {
  defineSchemaSheet,
  getResourceSchema,
  registerResourceSchema,
  resolveSchemaComponent,
  SchemaCombobox,
  SchemaSheet,
  SchemaTagsInput,
} from '../index';

describe('schemaSheet & SchemaRegistry', () => {
  it('registers and resolves resource schemas by key', () => {
    const schema = defineSchemaSheet<{ id: string }>({
      key: 'test:resource-entity',
      sections: [
        {
          fields: [
            {
              component: 'Text',
              formatValue: (r) => r?.id,
              label: 'ID',
              name: 'id',
            },
          ],
          id: 'meta',
          kind: 'descriptions',
        },
      ],
      title: 'Test Entity',
    });

    expect(getResourceSchema('test:resource-entity')).toBe(schema);

    const custom = registerResourceSchema('test:custom-entity', schema);
    expect(getResourceSchema('test:custom-entity')).toBe(custom);
  });

  it('renders descriptions, tabs, form validation, cross-field sync, and submit actions', async () => {
    const onSubmit = vi.fn();
    const onDelete = vi.fn();

    const schema = defineSchemaSheet<
      { id: string; status: string; title: string },
      { progress: number; status: string; title: string }
    >({
      actions: [
        {
          closeOnSuccess: true,
          key: 'delete',
          label: 'Remove',
          onClick: ({ record }) => {
            if (record) onDelete(record.id);
          },
          placement: 'footer-left',
          variant: 'ghost',
        },
        {
          key: 'save',
          label: 'Save Item',
          placement: 'footer-right',
          submit: true,
        },
      ],
      copyableId: ({ record }) => record?.id,
      sections: [
        {
          fields: [
            {
              component: 'CopyableCode',
              formatValue: (r) => r?.id,
              label: 'Identifier',
              name: 'id',
            },
            {
              component: 'ByteSize',
              componentProps: { unit: 'mb' },
              formatValue: () => 256,
              label: 'Bundle',
              name: 'sizeMb',
            },
          ],
          id: 'overview-sec',
          kind: 'descriptions',
          tab: 'overview',
          tabLabel: 'Overview',
        },
        {
          columns: 2,
          fields: [
            {
              colSpan: 2,
              component: 'Input',
              label: 'Title',
              name: 'title',
              required: true,
              rules: (val) =>
                String(val ?? '').trim().length >= 3 ||
                'Title must be at least 3 chars.',
            },
            {
              colSpan: 2,
              component: 'ProgressSteps',
              label: 'Progress',
              name: 'progress',
              onValueChange: (val, { setFieldValue }) => {
                if (Number(val) === 100) setFieldValue('status', 'done');
              },
            },
          ],
          id: 'config-sec',
          kind: 'form',
          tab: 'config',
          tabLabel: 'Config',
        },
      ],
      onSubmit,
      title: ({ record }) => record?.title ?? 'Empty',
      toInitialValues: (r) => ({
        progress: 25,
        status: r?.status ?? 'todo',
        title: r?.title ?? '',
      }),
    });

    const host = document.createElement('div');
    document.body.append(host);
    const errors: unknown[] = [];
    const app = createApp({
      render: () =>
        h(SchemaSheet, {
          mode: 'edit',
          open: true,
          record: { id: 'DRV-1', status: 'todo', title: 'Initial' },
          schema,
        }),
    });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);
    await nextTick();

    expect(errors).toEqual([]);
    const header = document.body.querySelector('[data-slot="sheet-header"]');
    expect(
      header?.querySelector('[data-slot="sheet-title"]')?.textContent?.trim(),
    ).toBe('Initial');
    expect(header?.querySelectorAll('button').length).toBe(0);
    expect(header?.querySelectorAll('[data-slot="badge"]').length).toBe(0);

    expect(document.body.textContent).toContain('DRV-1');
    expect(document.body.textContent).toContain('256 MB');
    expect(document.body.textContent).toContain('Overview');
    expect(document.body.textContent).toContain('Config');

    // Trigger footer-left delete action
    const removeBtn = [...document.body.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Remove'),
    );
    removeBtn?.click();
    await nextTick();
    expect(onDelete).toHaveBeenCalledWith('DRV-1');

    // Switch to Config tab and submit valid form
    const configTab = [...document.body.querySelectorAll('[role="tab"]')].find(
      (el) => el.textContent?.includes('Config'),
    ) as HTMLElement | undefined;
    configTab?.focus();
    configTab?.dispatchEvent(new FocusEvent('focus'));
    await nextTick();
    await nextTick();

    expect(configTab?.dataset.state).toBe('active');
    expect(document.body.textContent).toContain('Title');
    expect(document.body.textContent).toContain('100%');

    const formEl = document.body.querySelector('form');
    formEl?.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await nextTick();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        progress: 25,
        status: 'todo',
        title: 'Initial',
      }),
      expect.objectContaining({ mode: 'edit' }),
    );

    app.unmount();
    host.remove();
  });

  it('requires second click when footer action specifies confirmLabel', async () => {
    const onUninstall = vi.fn();
    const schema = defineSchemaSheet<{ id: string }>({
      actions: [
        {
          confirmLabel: 'Confirm uninstall?',
          key: 'uninstall',
          label: 'Uninstall',
          onClick: ({ record }) => {
            if (record) onUninstall(record.id);
          },
          placement: 'footer-left',
        },
      ],
      sections: [
        {
          fields: [
            {
              component: 'Text',
              formatValue: (r) => r?.id,
              label: 'ID',
              name: 'id',
            },
          ],
          id: 'meta',
          kind: 'descriptions',
        },
      ],
      title: 'Driver',
    });

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(SchemaSheet, {
          open: true,
          record: { id: 'v138' },
          schema,
        }),
    });
    app.mount(host);
    await nextTick();

    const btn = [...document.body.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Uninstall'),
    );
    btn?.click();
    await nextTick();
    expect(onUninstall).not.toHaveBeenCalled();
    expect(btn?.textContent).toContain('Confirm uninstall?');

    btn?.click();
    await nextTick();
    expect(onUninstall).toHaveBeenCalledWith('v138');

    app.unmount();
    host.remove();
  });

  it('supports collapsible sections, multi-select ToggleGroup, and reactive schema swaps', async () => {
    const driverVersion = ref<'142' | '148'>('148');
    const onSubmit = vi.fn();

    const dynamicSchema = computed(() =>
      defineSchemaSheet<Record<string, any>, Record<string, any>>({
        onSubmit,
        sections: [
          {
            fields: [
              {
                component: 'Input',
                defaultValue: 'Profile A',
                help: 'Used to recognize this browser profile.',
                id: 'dyn-name',
                label: 'Name',
                name: 'name',
                testId: 'dyn-name-input',
              },
              {
                component: 'ToggleGroup',
                componentProps: {
                  multiple: true,
                  options: [
                    { label: 'Font', value: 'font' },
                    { label: 'GPU', value: 'gpu' },
                  ],
                },
                defaultValue: ['font'],
                label: 'Disable Spoofing',
                name: 'disableSpoofing',
                testId: 'dyn-spoofing',
              },
              {
                component: 'Switch',
                defaultValue: false,
                help: 'Mute audio across tabs.',
                id: 'dyn-mute',
                label: 'Mute audio',
                name: 'muteAudio',
                testId: 'dyn-mute-switch',
              },
              {
                colSpan: 2,
                component: 'SwitchCard',
                defaultValue: false,
                description: 'Run without a visible browser window.',
                help: 'Applies unless overridden.',
                label: 'Headless mode',
                name: 'headless',
                testId: 'dyn-headless-card',
              },
            ],
            id: 'core',
            kind: 'form',
          },
          {
            collapsible: true,
            defaultOpen: false,
            fields:
              driverVersion.value === '142'
                ? [
                    {
                      component: 'Input',
                      defaultValue: 'NVIDIA',
                      id: 'dyn-gpu-vendor',
                      label: 'GPU Vendor',
                      name: 'gpuVendor',
                    },
                  ]
                : [
                    {
                      component: 'Input',
                      defaultValue: '15.0.0',
                      id: 'dyn-os-version',
                      label: 'OS Version',
                      name: 'osVersion',
                    },
                  ],
            id: 'advanced',
            kind: 'form',
            title: 'Advanced Params',
          },
        ],
        title: 'Dynamic Driver Form',
      }),
    );

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(SchemaSheet, {
          mode: 'create',
          open: true,
          schema: dynamicSchema.value,
        }),
    });
    app.mount(host);
    await nextTick();

    // Update profile name via input event and verify help tooltip icon renders
    expect(
      document.body.querySelector('[data-testid="dyn-name-input-help"]'),
    ).not.toBeNull();
    // Switch renders compact inline row with help icon and SwitchCard shows single non-duplicated title
    expect(
      document.body.querySelector('[data-testid="dyn-mute-switch-help"]'),
    ).not.toBeNull();
    expect(
      document.body.querySelector('[data-testid="dyn-headless-card-help"]'),
    ).not.toBeNull();
    const headlessLabels = [...document.body.querySelectorAll('label')].filter(
      (el) => el.textContent?.trim() === 'Headless mode',
    );
    expect(headlessLabels).toHaveLength(1);
    const nameInput = document.body.querySelector<HTMLInputElement>(
      '[data-testid="dyn-name-input"]',
    );
    expect(nameInput).not.toBeNull();
    if (nameInput) {
      nameInput.value = 'Edited Name';
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    // Toggle multi-select GPU button alongside Font
    const gpuToggle = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'GPU',
    );
    gpuToggle?.click();
    await nextTick();

    // Expand collapsible section and confirm 148 field renders initially
    expect(document.body.querySelector('#dyn-os-version')).toBeNull();
    const toggleBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-advanced"]',
    );
    expect(toggleBtn).not.toBeNull();
    toggleBtn?.click();
    await nextTick();
    expect(document.body.querySelector('#dyn-os-version')).not.toBeNull();

    // Swap driver version from 148 -> 142 while sheet stays open
    driverVersion.value = '142';
    await nextTick();
    await nextTick();
    expect(document.body.querySelector('#dyn-os-version')).toBeNull();
    const gpuVendorInput =
      document.body.querySelector<HTMLInputElement>('#dyn-gpu-vendor');
    expect(gpuVendorInput).not.toBeNull();
    expect(gpuVendorInput?.value).toBe('NVIDIA');
    // Typed name must not be clobbered by schema swap
    expect(nameInput?.value).toBe('Edited Name');

    const formEl = document.body.querySelector('form');
    formEl?.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await nextTick();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        disableSpoofing: ['font', 'gpu'],
        gpuVendor: 'NVIDIA',
        name: 'Edited Name',
      }),
      expect.objectContaining({ mode: 'create' }),
    );

    app.unmount();
    host.remove();
  });

  it('passes setFieldValue to both tabbed and untabbed custom slot sections', async () => {
    const onSubmit = vi.fn();
    const schema = defineSchemaSheet<Record<string, any>>({
      onSubmit,
      sections: [
        {
          fields: [
            {
              component: 'Input',
              defaultValue: 'old-tabbed',
              label: 'Tabbed Value',
              name: 'tabbedValue',
            },
          ],
          id: 'tab-fields',
          kind: 'form',
          tab: 'main',
          tabLabel: 'Main',
        },
        {
          fields: [],
          id: 'tabbed-slot',
          kind: 'slot',
          slotName: 'tabbed-helper',
          tab: 'main',
          tabLabel: 'Main',
        },
        {
          fields: [
            {
              component: 'Input',
              defaultValue: 'old-untabbed',
              label: 'Untabbed Value',
              name: 'untabbedValue',
            },
          ],
          id: 'root-fields',
          kind: 'form',
        },
        {
          fields: [],
          id: 'untabbed-slot',
          kind: 'slot',
          slotName: 'untabbed-helper',
        },
      ],
      title: 'Slot Test',
    });

    const host = document.createElement('div');
    document.body.append(host);
    const errors: unknown[] = [];
    const app = createApp({
      render: () =>
        h(
          SchemaSheet,
          { mode: 'edit', open: true, schema },
          {
            'tabbed-helper': ({ setFieldValue }: any) =>
              h(
                'button',
                {
                  'data-testid': 'btn-tabbed-set',
                  onClick: () => setFieldValue('tabbedValue', 'new-tabbed'),
                  type: 'button',
                },
                'Set Tabbed',
              ),
            'untabbed-helper': ({ setFieldValue }: any) =>
              h(
                'button',
                {
                  'data-testid': 'btn-untabbed-set',
                  onClick: () => setFieldValue('untabbedValue', 'new-untabbed'),
                  type: 'button',
                },
                'Set Untabbed',
              ),
          },
        ),
    });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);
    await nextTick();

    document
      .querySelector<HTMLButtonElement>('[data-testid="btn-tabbed-set"]')
      ?.click();
    document
      .querySelector<HTMLButtonElement>('[data-testid="btn-untabbed-set"]')
      ?.click();
    await nextTick();

    expect(errors).toEqual([]);
    const formEl = document.body.querySelector('form');
    formEl?.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await nextTick();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        tabbedValue: 'new-tabbed',
        untabbedValue: 'new-untabbed',
      }),
      expect.anything(),
    );

    app.unmount();
    host.remove();
  });

  it('collapses sibling collapsible sections when accordion is enabled', async () => {
    const schema = defineSchemaSheet({
      accordion: true,
      sections: [
        {
          collapsible: true,
          defaultOpen: true,
          fields: [{ component: 'Input', label: 'A', name: 'a' }],
          id: 'sec-a',
          kind: 'form',
          title: 'Section A',
        },
        {
          collapsible: true,
          defaultOpen: false,
          fields: [{ component: 'Input', label: 'B', name: 'b' }],
          id: 'sec-b',
          kind: 'form',
          title: 'Section B',
        },
      ],
      title: 'Accordion Sheet',
    });

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () => h(SchemaSheet, { mode: 'edit', open: true, schema }),
    });
    app.mount(host);
    await nextTick();

    const toggleA = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-sec-a"]',
    );
    const toggleB = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-sec-b"]',
    );
    expect(toggleA?.getAttribute('aria-expanded')).toBe('true');
    expect(toggleB?.getAttribute('aria-expanded')).toBe('false');

    toggleB?.click();
    await nextTick();
    expect(toggleA?.getAttribute('aria-expanded')).toBe('false');
    expect(toggleB?.getAttribute('aria-expanded')).toBe('true');

    app.unmount();
    host.remove();
  });

  it('supports embedded headless form rendering with external activeTab control', async () => {
    const onSubmit = vi.fn();
    const schema = defineSchemaSheet<{ name: string }>({
      onSubmit,
      sections: [
        {
          fields: [{ component: 'Input', label: 'Overview', name: 'ov' }],
          id: 's-ov',
          kind: 'form',
          tab: 'overview',
          tabLabel: 'Overview',
        },
        {
          fields: [{ component: 'Input', label: 'Detail', name: 'dt' }],
          id: 's-dt',
          kind: 'form',
          tab: 'detail',
          tabLabel: 'Detail',
        },
      ],
      title: 'Embedded Form',
    });

    const host = document.createElement('div');
    document.body.append(host);
    const activeTab = ref('detail');
    const app = createApp({
      render: () =>
        h(SchemaSheet, {
          activeTab: activeTab.value,
          embedded: true,
          hideTabs: true,
          mode: 'edit',
          'onUpdate:activeTab': (v: string) => {
            activeTab.value = v;
          },
          open: true,
          schema,
        }),
    });
    app.mount(host);
    await nextTick();

    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(host.querySelector('form')).not.toBeNull();

    app.unmount();
    host.remove();
  });

  it('registers Combobox and TagsInput built-in widgets and supports chips/csv editing', async () => {
    expect(resolveSchemaComponent('Combobox')).toBeDefined();
    expect(resolveSchemaComponent('TagsInput')).toBeDefined();

    const groupVal = ref('marketing');
    const tagsCsv = ref('vip, sea');

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h('div', [
          h(SchemaCombobox, {
            modelValue: groupVal.value,
            'onUpdate:modelValue': (v: string) => {
              groupVal.value = v;
            },
            options: [
              { badge: '4', label: 'default', value: 'default' },
              { badge: '2', label: 'marketing', value: 'marketing' },
            ],
            testId: 'combo-test',
          }),
          h(SchemaTagsInput, {
            modelValue: tagsCsv.value,
            'onUpdate:modelValue': (v: string | string[]) => {
              tagsCsv.value = Array.isArray(v) ? v.join(', ') : v;
            },
            suggestions: [{ badge: '3', label: 'checkout', value: 'checkout' }],
            testId: 'tags-test',
            valueType: 'csv',
          }),
        ]),
    });
    app.mount(host);
    await nextTick();

    const comboBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="combo-test"]',
    );
    expect(comboBtn?.textContent).toContain('marketing');

    const tagsHost = host.querySelector('[data-testid="tags-test"]');
    const tagInput = tagsHost?.querySelector('input');
    expect(tagsHost?.textContent).toContain('vip');
    expect(tagsHost?.textContent).toContain('sea');

    if (tagInput) {
      tagInput.value = 'Checkout';
      tagInput.dispatchEvent(new Event('input'));
      tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await nextTick();
    }
    expect(tagsCsv.value).toBe('vip, sea, checkout');

    const removeVip = tagsHost?.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove vip"]',
    );
    removeVip?.click();
    await nextTick();
    expect(tagsCsv.value).toBe('sea, checkout');

    const urlHost = document.createElement('div');
    document.body.append(urlHost);
    const urlsCsv = ref('');
    const urlApp = createApp({
      render: () =>
        h(SchemaTagsInput, {
          inlineSuggestions: true,
          lowercase: false,
          modelValue: urlsCsv.value,
          'onUpdate:modelValue': (v: string | string[]) => {
            urlsCsv.value = Array.isArray(v) ? v.join(', ') : v;
          },
          suggestions: [
            { label: 'Google', value: 'https://google.com' },
            { label: 'Facebook', value: 'https://facebook.com' },
          ],
          testId: 'url-tags-test',
          valueType: 'csv',
        }),
    });
    urlApp.mount(urlHost);
    await nextTick();

    const quickGoogle = [...urlHost.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Google'),
    );
    quickGoogle?.click();
    await nextTick();
    expect(urlsCsv.value).toBe('https://google.com');

    const urlInput = urlHost.querySelector('input');
    if (urlInput) {
      urlInput.value = 'https://example.com/PathCase';
      urlInput.dispatchEvent(new Event('input'));
      urlInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await nextTick();
    }
    expect(urlsCsv.value).toBe(
      'https://google.com, https://example.com/PathCase',
    );

    urlApp.unmount();
    urlHost.remove();

    app.unmount();
    host.remove();
  });
});
