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
      class="gap-3 py-4"
    >
      <CardHeader class="px-4">
        <CardTitle class="text-base">{{ cmp.title }}</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-3 px-4">
        <Alert
          v-if="cmp.analogy"
          class="border-dashed border-primary/40 bg-primary/5 py-2"
        >
          <AlertDescription class="text-sm leading-relaxed text-foreground">
            {{ cmp.analogy }}
          </AlertDescription>
        </Alert>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left text-sm">
            <thead>
              <tr class="border-b border-border">
                <th
                  class="py-1.5 pr-2 text-xs font-medium text-muted-foreground"
                >
                  —
                </th>
                <th class="py-1.5 pr-2 font-semibold">
                  {{ cmp.columns[0] }}
                </th>
                <th class="py-1.5 font-semibold">{{ cmp.columns[1] }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, ri) in cmp.rows"
                :key="ri"
                class="border-b border-border/50 align-top last:border-0"
              >
                <td class="py-2 pr-2 text-xs font-medium text-muted-foreground">
                  {{ row.aspect }}
                </td>
                <td class="py-2 pr-2 leading-snug">{{ row.a }}</td>
                <td class="py-2 leading-snug">{{ row.b }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
