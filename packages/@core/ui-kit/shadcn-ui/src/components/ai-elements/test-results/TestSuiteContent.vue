<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

import { cn } from '@operon-core/shared/utils'

import { CollapsibleContent } from '../../../ui/collapsible'

type TestSuiteContentProps = InstanceType<typeof CollapsibleContent>['$props']

interface Props extends /* @vue-ignore */ TestSuiteContentProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
</script>

<template>
  <CollapsibleContent
    :class="cn('border-t', props.class)"
    v-bind="$attrs"
  >
    <div class="divide-y">
      <slot></slot>
    </div>
  </CollapsibleContent>
</template>
