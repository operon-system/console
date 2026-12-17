<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { useId } from 'vue';

import { cn } from '@operon/utils';

defineOptions({ name: 'SpotlightBeam' });

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    fill?: string;
    fillOpacity?: number | string;
  }>(),
  {
    class: undefined,
    fill: 'currentColor',
    fillOpacity: 0.21,
  },
);

const filterId = `landing-spotlight-${useId()}`;
</script>

<template>
  <svg
    aria-hidden="true"
    viewBox="0 0 3787 2842"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    :class="
      cn(
        'landing-spotlight-beam pointer-events-none absolute z-[1] h-[155%] w-[138%] text-foreground/15 opacity-0 lg:w-[84%] dark:text-foreground/35',
        props.class,
      )
    "
  >
    <g :filter="`url(#${filterId})`">
      <ellipse
        cx="1924.71"
        cy="273.501"
        rx="1924.71"
        ry="273.501"
        transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
        :fill="props.fill"
        :fill-opacity="props.fillOpacity"
      />
    </g>
    <defs>
      <filter
        :id="filterId"
        x="0.860352"
        y="0.838989"
        width="3785.16"
        height="2840.26"
        filterUnits="userSpaceOnUse"
        color-interpolation-filters="sRGB"
      >
        <feFlood flood-opacity="0" result="BackgroundImageFix" />
        <feBlend
          mode="normal"
          in="SourceGraphic"
          in2="BackgroundImageFix"
          result="shape"
        />
        <feGaussianBlur
          stdDeviation="151"
          result="effect1_foregroundBlur_spotlight"
        />
      </filter>
    </defs>
  </svg>
</template>
