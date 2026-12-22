<script setup lang="ts">
defineOptions({ name: 'OperonGhostMark' });

withDefaults(
  defineProps<{
    size?: number;
  }>(),
  {
    size: 28,
  },
);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 400 400"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M200 14C294.993 14 372 91.007 372 186V342C372 366.301 352.301 386 328 386C296 386 296 351 264 351C232 351 232 386 200 386C168 386 168 351 136 351C104 351 104 386 72 386C47.699 386 28 366.301 28 342V186C28 91.007 105.007 14 200 14Z"
      fill="currentColor"
    />
    <rect
      x="112"
      y="154"
      width="56"
      height="64"
      rx="28"
      fill="hsl(var(--background))"
    />
    <rect
      x="232"
      y="154"
      width="56"
      height="64"
      rx="28"
      fill="hsl(var(--background))"
    />
  </svg>
</template>
