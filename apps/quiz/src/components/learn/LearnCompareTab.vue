<script lang="ts" setup>
import type { QuizComparison } from '@operon/quiz-core';

import {
  Alert,
  AlertDescription,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'LearnCompareTab' });

defineProps<{
  comparisons: QuizComparison[];
}>();
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="learn-compare">
    <Card
      v-for="(cmp, ci) in comparisons"
      :key="cmp.id ?? `${ci}`"
      class="gap-0 overflow-hidden py-0"
    >
      <CardHeader class="gap-1 border-b border-border/60 p-4">
        <CardTitle class="text-sm leading-snug font-semibold sm:text-base">
          <InlineCodeText :text="cmp.title" />
        </CardTitle>
        <Alert
          v-if="cmp.analogy"
          class="mt-2 border-dashed border-primary/40 bg-primary/5 py-2"
        >
          <AlertDescription
            class="text-xs leading-relaxed text-foreground sm:text-sm"
          >
            <InlineCodeText :text="cmp.analogy" />
          </AlertDescription>
        </Alert>
      </CardHeader>
      <CardContent class="p-0">
        <div class="overflow-x-auto">
          <table
            class="w-full min-w-[520px] border-collapse text-left text-xs sm:text-sm"
          >
            <thead>
              <tr
                class="border-b border-border bg-muted/40 text-muted-foreground"
              >
                <th class="w-[22%] p-3 text-xs font-medium">
                  {{ $t('quiz.learnCompareAspect') }}
                </th>
                <th class="w-[39%] p-3 font-semibold text-foreground">
                  <InlineCodeText :text="cmp.columns[0]" />
                </th>
                <th class="w-[39%] p-3 font-semibold text-foreground">
                  <InlineCodeText :text="cmp.columns[1]" />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, ri) in cmp.rows"
                :key="ri"
                class="border-b border-border/50 align-top last:border-0"
              >
                <td class="p-3 font-medium text-muted-foreground">
                  {{ row.aspect }}
                </td>
                <td class="p-3 leading-relaxed text-foreground">
                  <InlineCodeText :text="row.a" />
                </td>
                <td class="p-3 leading-relaxed text-foreground">
                  <InlineCodeText :text="row.b" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
