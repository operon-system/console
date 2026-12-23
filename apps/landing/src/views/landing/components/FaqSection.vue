<script setup lang="ts">
import { computed } from 'vue';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@operon-core/shadcn-ui';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SectionHeader from '#/components/SectionHeader.vue';
import { $t } from '#/locales';

export interface FaqItem {
  answer: string;
  question: string;
  value: string;
}

defineOptions({ name: 'FaqSection' });

const props = withDefaults(
  defineProps<{
    badge?: string;
    items?: readonly FaqItem[];
    subtitle?: string;
    title?: string;
  }>(),
  {
    badge: undefined,
    items: undefined,
    subtitle: undefined,
    title: undefined,
  },
);

const resolvedItems = computed<readonly FaqItem[]>(
  () =>
    props.items ?? [
      {
        answer: $t('landing.faq1A'),
        question: $t('landing.faq1Q'),
        value: 'faq-1',
      },
      {
        answer: $t('landing.faq2A'),
        question: $t('landing.faq2Q'),
        value: 'faq-2',
      },
      {
        answer: $t('landing.faq3A'),
        question: $t('landing.faq3Q'),
        value: 'faq-3',
      },
      {
        answer: $t('landing.faq4A'),
        question: $t('landing.faq4Q'),
        value: 'faq-4',
      },
      {
        answer: $t('landing.faq5A'),
        question: $t('landing.faq5Q'),
        value: 'faq-5',
      },
      {
        answer: $t('landing.faq6A'),
        question: $t('landing.faq6Q'),
        value: 'faq-6',
      },
    ],
);

const splitIndex = computed(() => Math.ceil(resolvedItems.value.length / 2));
const leftFaqs = computed(() => resolvedItems.value.slice(0, splitIndex.value));
const rightFaqs = computed(() => resolvedItems.value.slice(splitIndex.value));
</script>

<template>
  <section
    id="faq"
    data-section="faq"
    data-testid="faq-section"
    class="w-full scroll-mt-20 border-t border-border/50 bg-muted/25 py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 sm:px-8 lg:px-10"
    >
      <SectionHeader
        :badge="props.badge ?? $t('landing.faqBadge')"
        :subtitle="props.subtitle ?? $t('landing.faqSubtitle')"
        :title="props.title ?? $t('landing.faqTitle')"
        title-test-id="faq-title"
      />

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-10">
        <Accordion
          type="single"
          collapsible
          class="w-full"
          data-faq-col="left"
          data-testid="faq-col-left"
        >
          <ScrollReveal
            v-for="(faq, idx) in leftFaqs"
            :key="faq.value"
            :delay-ms="idx * 50"
          >
            <AccordionItem
              :value="faq.value"
              :data-testid="`faq-item-${faq.value}`"
            >
              <AccordionTrigger
                :data-testid="`faq-trigger-${faq.value}`"
                class="py-4 text-left text-sm font-medium"
              >
                {{ faq.question }}
              </AccordionTrigger>
              <AccordionContent
                class="pt-0 pb-4 text-xs leading-relaxed text-muted-foreground"
              >
                {{ faq.answer }}
              </AccordionContent>
            </AccordionItem>
          </ScrollReveal>
        </Accordion>

        <Accordion
          type="single"
          collapsible
          class="w-full"
          data-faq-col="right"
          data-testid="faq-col-right"
        >
          <ScrollReveal
            v-for="(faq, idx) in rightFaqs"
            :key="faq.value"
            :delay-ms="(idx + leftFaqs.length) * 50"
          >
            <AccordionItem
              :value="faq.value"
              :data-testid="`faq-item-${faq.value}`"
            >
              <AccordionTrigger
                :data-testid="`faq-trigger-${faq.value}`"
                class="py-4 text-left text-sm font-medium"
              >
                {{ faq.question }}
              </AccordionTrigger>
              <AccordionContent
                class="pt-0 pb-4 text-xs leading-relaxed text-muted-foreground"
              >
                {{ faq.answer }}
              </AccordionContent>
            </AccordionItem>
          </ScrollReveal>
        </Accordion>
      </div>
    </div>
  </section>
</template>
