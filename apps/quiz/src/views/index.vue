<script lang="ts" setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { BookOpenCheck, CloudDownload, Plus, Upload } from '@lucide/vue';

import QuizHubPanel from '../components/hub/hub-panel.vue';
import QuizLibraryPanel from '../components/library/library-panel.vue';
import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import { $t } from '../locales';

defineOptions({ name: 'QuizIndexView' });

const props = withDefaults(
  defineProps<{
    initialTab?: 'hub' | 'library';
  }>(),
  {
    initialTab: 'library',
  },
);

const route = useRoute();
const router = useRouter();
const kernel = useKernel();

const activeTab = ref<'hub' | 'library'>(
  route.name === 'QuizHub' ? 'hub' : props.initialTab,
);
const importOpen = ref(false);
const createOpen = ref(false);

watch(
  () => route.name,
  (name) => {
    if (name === 'QuizHub') activeTab.value = 'hub';
    else if (name === 'QuizIndex') activeTab.value = 'library';
  },
);

watch(activeTab, (tab) => {
  const targetName = tab === 'hub' ? 'QuizHub' : 'QuizIndex';
  if (route.name !== targetName && router.hasRoute(targetName)) {
    void router.replace({ name: targetName });
  }
});

function notify(severity: 'error' | 'info' | 'success', title: string) {
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels: ['toast'],
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}
</script>

<template>
  <Tabs
    v-model="activeTab"
    :unmount-on-hide="true"
    class="flex h-full min-h-0 flex-col"
  >
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <template #header-left>
        <TabsList class="flex w-fit max-w-full flex-nowrap overflow-x-auto">
          <TabsTrigger
            value="library"
            class="shrink-0 gap-1.5 whitespace-nowrap"
          >
            <BookOpenCheck class="size-3.5 shrink-0" />
            <span>{{ $t('quiz.tabLibrary') }}</span>
          </TabsTrigger>
          <TabsTrigger value="hub" class="shrink-0 gap-1.5 whitespace-nowrap">
            <CloudDownload class="size-3.5 shrink-0" />
            <span>{{ $t('quiz.tabHub') }}</span>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <Button
          variant="outline"
          size="sm"
          class="size-9 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          :aria-label="$t('quiz.importBtn')"
          :title="$t('quiz.importBtn')"
          @click="importOpen = true"
        >
          <Upload />
          <span class="hidden sm:inline">{{ $t('quiz.importBtn') }}</span>
        </Button>
        <Button
          size="sm"
          class="size-9 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          :aria-label="$t('quiz.newQuiz')"
          :title="$t('quiz.newQuiz')"
          @click="createOpen = true"
        >
          <Plus />
          <span class="hidden sm:inline">{{ $t('quiz.newQuiz') }}</span>
        </Button>
      </template>

      <TabsContent
        value="library"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizLibraryPanel
          @create="createOpen = true"
          @import="importOpen = true"
          @notify="notify"
        />
      </TabsContent>

      <TabsContent
        value="hub"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizHubPanel @notify="notify" />
      </TabsContent>

      <QuizImportDialog
        v-model:open="importOpen"
        @imported="
          (_title, count) => {
            activeTab = 'library';
            notify('success', $t('quiz.quizImported', { count }));
          }
        "
      />
      <QuizCreateSheet
        v-model:open="createOpen"
        @created="
          () => {
            activeTab = 'library';
            notify('success', $t('quiz.quizCreated'));
          }
        "
      />
    </Page>
  </Tabs>
</template>
