<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { Compass, Play } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'BatchNavigateDialog' });

const props = withDefaults(
  defineProps<{
    launchTarget?: BrowserProfileRecord | null;
    targets: BrowserProfileRecord[];
  }>(),
  {
    launchTarget: null,
  },
);

const emit = defineEmits<{
  batchSubmit: [
    payload: {
      action: 'goto' | 'reload';
      newTab: boolean;
      targets: BrowserProfileRecord[];
      url: string;
    },
  ];
  launchSubmit: [profile: BrowserProfileRecord, url: string];
}>();

const open = defineModel<boolean>('open', { default: false });

type NavMode = 'goto' | 'new_tab' | 'reload';
const navMode = ref<NavMode>('goto');
const urlValue = ref('');

const isLaunchMode = computed(() => Boolean(props.launchTarget));
const runningTargets = computed(() => props.targets.filter((t) => t.isRunning));
const requiresUrl = computed(
  () => isLaunchMode.value || navMode.value !== 'reload',
);

watch(open, (visible) => {
  if (visible) {
    navMode.value = 'goto';
    urlValue.value = props.launchTarget?.startupUrls?.[0] ?? '';
  }
});

function handleSubmit() {
  const trimmedUrl = urlValue.value.trim();
  if (requiresUrl.value && !trimmedUrl) return;

  if (props.launchTarget) {
    emit('launchSubmit', props.launchTarget, trimmedUrl);
    open.value = false;
    return;
  }

  emit('batchSubmit', {
    action: navMode.value === 'reload' ? 'reload' : 'goto',
    newTab: navMode.value === 'new_tab',
    targets: runningTargets.value,
    url: trimmedUrl,
  });
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[440px]">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Play v-if="isLaunchMode" class="text-success size-4" />
          <Compass v-else class="text-primary size-4" />
          <span>
            {{
              isLaunchMode
                ? $t('browsers.launch_url_title', {
                    name: launchTarget?.name || '',
                  })
                : $t('browsers.batch_nav_title')
            }}
          </span>
        </DialogTitle>
        <DialogDescription v-if="!isLaunchMode">
          {{
            $t('browsers.batch_nav_desc', {
              count: runningTargets.length,
            })
          }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3.5 py-2">
        <ToggleGroup
          v-if="!isLaunchMode"
          :model-value="navMode"
          type="single"
          variant="outline"
          class="grid w-full grid-cols-3"
          @update:model-value="(val) => val && (navMode = val as NavMode)"
        >
          <ToggleGroupItem value="goto" class="text-xs">
            {{ $t('browsers.batch_nav_action_goto') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="new_tab" class="text-xs">
            {{ $t('browsers.batch_nav_action_new_tab') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="reload" class="text-xs">
            {{ $t('browsers.batch_nav_action_reload') }}
          </ToggleGroupItem>
        </ToggleGroup>

        <Field v-if="requiresUrl">
          <FieldLabel for="batch-nav-url">
            {{ $t('browsers.batch_nav_url_label') }}
          </FieldLabel>
          <Input
            id="batch-nav-url"
            v-model="urlValue"
            class="font-mono text-xs"
            :placeholder="$t('browsers.batch_nav_url_ph')"
            @keydown.enter.prevent="handleSubmit"
          />
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="
            (requiresUrl && !urlValue.trim()) ||
            (!isLaunchMode && runningTargets.length === 0)
          "
          @click="handleSubmit"
        >
          {{
            isLaunchMode
              ? $t('browsers.launch_url_submit')
              : $t('browsers.batch_nav_submit')
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
