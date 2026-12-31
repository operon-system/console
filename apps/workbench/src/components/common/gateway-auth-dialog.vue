<script lang="ts" setup>
import type { GatewayAuthDialogLabels } from '@operon/common-ui';

import { computed } from 'vue';

import { GatewayAuthDialog as SharedGatewayAuthDialog } from '@operon/common-ui';

import {
  gatewayAuthRequired,
  setGatewayAuthRequired,
  setWebGatewayToken,
} from '#/kernel/gateway-token';
import { $t } from '#/locales';
import { useNotificationStore } from '#/store/notification';

defineOptions({ name: 'GatewayAuthDialog' });

const props = withDefaults(
  defineProps<{
    gatewayPort?: number;
    reloadOnPair?: boolean;
  }>(),
  {
    gatewayPort: 8765,
    reloadOnPair: () => import.meta.env?.MODE !== 'test',
  },
);

const emit = defineEmits<{
  paired: [token: string];
}>();

const labels = computed<GatewayAuthDialogLabels>(() => ({
  cancel: $t('page.gateway.pairCancel'),
  commandLabel: $t('page.gateway.pairCommandLabel'),
  connect: $t('page.gateway.pairConnect'),
  connecting: $t('page.gateway.pairConnecting'),
  copy: $t('page.overview.installCopy'),
  copyAria: $t('page.gateway.pairCopyCommand'),
  description: $t('page.gateway.pairDescription'),
  invalidToken: $t('page.gateway.pairInvalidToken'),
  requestFailed: (status) => $t('page.gateway.pairRequestFailed', { status }),
  title: $t('page.gateway.pairTitle'),
  tokenHint: $t('page.gateway.pairTokenHint'),
  tokenLabel: $t('page.gateway.pairTokenLabel'),
  tokenPlaceholder: $t('page.gateway.pairTokenPlaceholder'),
  unreachable: $t('page.gateway.pairGatewayUnreachable'),
}));

function handlePaired(token: string) {
  setWebGatewayToken(token);
  void useNotificationStore().push({
    channels: ['in-app'],
    severity: 'success',
    title: $t('page.gateway.pairSuccess'),
  });
  emit('paired', token);
}
</script>

<template>
  <SharedGatewayAuthDialog
    :gateway-port="props.gatewayPort"
    :labels="labels"
    :open="gatewayAuthRequired"
    :reload-on-pair="props.reloadOnPair"
    @paired="handlePaired"
    @update:open="setGatewayAuthRequired"
  />
</template>
