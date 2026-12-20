<script lang="ts" setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import {
  Button,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import {
  BookOpenCheck,
  CloudDownload,
  Menu,
  Plus,
  RefreshCw,
  Upload,
} from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'QuizMenuDrawer' });

const props = defineProps<{
  current: 'hub' | 'index';
}>();

const emit = defineEmits<{
  create: [];
  import: [];
  refresh: [];
}>();

const route = useRoute();
const router = useRouter();
const open = ref(false);

function navigate(name: 'QuizHub' | 'QuizIndex') {
  open.value = false;
  if (route.name !== name) {
    void router.push({ name });
  }
}

function run(action: 'create' | 'import' | 'refresh') {
  open.value = false;
  if (action === 'create') emit('create');
  else if (action === 'import') emit('import');
  else emit('refresh');
}
</script>

<template>
  <Button
    variant="ghost"
    size="icon"
    class="size-10 shrink-0 md:hidden"
    :aria-label="$t('quiz.menuTitle')"
    :title="$t('quiz.menuTitle')"
    @click="open = true"
  >
    <Menu class="size-5" />
  </Button>

  <Sheet v-model:open="open">
    <SheetContent side="left" class="flex w-72 max-w-[85vw] flex-col gap-0 p-0">
      <SheetHeader class="border-b border-border/70 px-5 pt-5 pr-12 pb-4">
        <SheetTitle>{{ $t('quiz.menuTitle') }}</SheetTitle>
        <SheetDescription class="sr-only">
          {{ $t('quiz.menuDesc') }}
        </SheetDescription>
      </SheetHeader>

      <nav
        class="flex flex-col gap-1 px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <Button
          variant="ghost"
          class="h-11 justify-start gap-2.5 px-3"
          :class="props.current === 'index' ? 'bg-muted font-semibold' : ''"
          @click="navigate('QuizIndex')"
        >
          <BookOpenCheck data-icon="inline-start" />
          <span>{{ $t('quiz.backToLibrary') }}</span>
        </Button>

        <Button
          variant="ghost"
          class="h-11 justify-start gap-2.5 px-3"
          :class="props.current === 'hub' ? 'bg-muted font-semibold' : ''"
          @click="navigate('QuizHub')"
        >
          <CloudDownload data-icon="inline-start" />
          <span>{{ $t('quiz.hubTitle') }}</span>
        </Button>

        <Separator v-if="props.current === 'index'" class="my-2" />

        <template v-if="props.current === 'index'">
          <Button
            variant="ghost"
            class="h-11 justify-start gap-2.5 px-3"
            @click="run('create')"
          >
            <Plus data-icon="inline-start" />
            <span>{{ $t('quiz.newQuiz') }}</span>
          </Button>

          <Button
            variant="ghost"
            class="h-11 justify-start gap-2.5 px-3"
            @click="run('import')"
          >
            <Upload data-icon="inline-start" />
            <span>{{ $t('quiz.importBtn') }}</span>
          </Button>
        </template>

        <Button
          variant="ghost"
          class="h-11 justify-start gap-2.5 px-3"
          @click="run('refresh')"
        >
          <RefreshCw data-icon="inline-start" />
          <span>{{ $t('quiz.refresh') }}</span>
        </Button>
      </nav>
    </SheetContent>
  </Sheet>
</template>
