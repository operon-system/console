<script setup lang="ts">
import type { Component } from 'vue';

import type { OperonEcosystemAppId } from '@operon/constants';

import type { AccountExtensionTab } from '../types';

import { computed, inject, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { OPERON_ECOSYSTEM_APPS, OPERON_PORTFOLIO_URL } from '@operon/constants';
import { useKernel } from '@operon/kernel';
import { $t } from '@operon/locales';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  OperonEcosystemSwitcher,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  Copy,
  ExternalLink,
  Mail,
  RefreshCw,
  ShoppingBag,
  Terminal,
} from '@lucide/vue';

import { resolveSafeReturnTo } from '../adapters/return-to';
import AccountAuthCard from '../components/AccountAuthCard.vue';
import AccountProfileTab from '../components/AccountProfileTab.vue';
import AccountSecurityTab from '../components/AccountSecurityTab.vue';
import AccountWorkspaceTab from '../components/AccountWorkspaceTab.vue';
import OperonGhostMark from '../components/OperonGhostMark.vue';
import { ACCOUNT_EXTENSION_TABS_KEY } from '../types';

defineOptions({ name: 'AccountIndex' });

const props = withDefaults(
  defineProps<{
    extraTabs?: AccountExtensionTab[];
  }>(),
  {
    extraTabs: () => [],
  },
);

const ECOSYSTEM_ICON_MAP: Record<OperonEcosystemAppId, Component> = {
  browser: Terminal,
  quiz: BookOpenCheck,
  store: ShoppingBag,
};

const ecosystemApps = OPERON_ECOSYSTEM_APPS.map((app) => ({
  ...app,
  icon: ECOSYSTEM_ICON_MAP[app.id],
}));

const kernel = useKernel();
const route = useRoute();
const router = useRouter();
const injectedTabs = inject(ACCOUNT_EXTENSION_TABS_KEY, []);

const extensionTabs = computed<AccountExtensionTab[]>(() => [
  ...props.extraTabs,
  ...injectedTabs,
]);

const returnToUrl = computed(() =>
  resolveSafeReturnTo(
    typeof route.query.return_to === 'string' ? route.query.return_to : null,
  ),
);

const account = computed(() => kernel.account);
const activeTab = ref('info');
const loading = ref(false);
const saving = ref(false);
const authBusy = ref(false);
const authError = ref('');
const authInfo = ref('');
const copied = ref(false);

const fullName = ref('');
const avatarUrl = ref('');
const bio = ref('');
const email = ref('');
const userId = ref('');
const roles = ref<string[]>([]);

const initials = computed(() => {
  if (!fullName.value) return 'OP';
  const parts = fullName.value.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts.at(-1)?.[0] ?? ''}`.toUpperCase();
  }
  return fullName.value.slice(0, 2).toUpperCase();
});

const isSuperadmin = computed(
  () => roles.value.includes('superadmin') || kernel.auth.isSuperadmin,
);

const showAuthGate = computed(() =>
  Boolean(
    account.value &&
    account.value.capabilities.authForms &&
    !account.value.isAuthenticated,
  ),
);

const manageUrlWithReturn = computed(() => {
  const base = account.value?.capabilities.manageUrl;
  if (!base) return undefined;
  if (globalThis.window === undefined) return base;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}return_to=${encodeURIComponent(window.location.href)}`;
});

async function loadProfile() {
  if (!account.value) {
    kernel.events.notify('error', $t('account.profileUnavailable'));
    return;
  }
  if (showAuthGate.value) return;

  loading.value = true;
  try {
    const profile = await account.value.getProfile();
    fullName.value = profile.fullName;
    avatarUrl.value = profile.avatarUrl;
    bio.value = profile.bio;
    email.value = profile.email;
    userId.value = profile.userId;
    roles.value = profile.roles;
    if (account.value.capabilities.inRecovery) {
      activeTab.value = 'security';
    }
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : $t('account.loadError');
    kernel.events.notify('error', msg);
  } finally {
    loading.value = false;
  }
}

async function handleSaveProfile() {
  if (!account.value || !userId.value) return;
  saving.value = true;
  try {
    await account.value.updateProfile({
      avatarUrl: avatarUrl.value,
      bio: bio.value,
      fullName: fullName.value,
    });
    kernel.events.notify('success', $t('account.saveSuccess'));
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : $t('account.saveError');
    kernel.events.notify('error', msg);
  } finally {
    saving.value = false;
  }
}

async function handleChangePassword(newPassword: string) {
  if (!account.value?.changePassword) return;
  try {
    await account.value.changePassword(newPassword);
    kernel.events.notify('success', $t('account.passwordUpdated'));
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : $t('account.passwordUpdateError');
    kernel.events.notify('error', msg);
  }
}

async function handleSignIn(userEmail: string, password: string) {
  if (!account.value?.signIn) return;
  authBusy.value = true;
  authError.value = '';
  authInfo.value = '';
  try {
    await account.value.signIn(userEmail, password);
    if (returnToUrl.value && globalThis.window !== undefined) {
      window.location.assign(returnToUrl.value);
      return;
    }
    await loadProfile();
  } catch (error) {
    authError.value =
      error instanceof Error && error.message
        ? error.message
        : $t('account.authError');
  } finally {
    authBusy.value = false;
  }
}

async function handleSignUp(userEmail: string, password: string) {
  if (!account.value?.signUp) return;
  authBusy.value = true;
  authError.value = '';
  authInfo.value = '';
  try {
    await account.value.signUp(
      userEmail,
      password,
      globalThis.window === undefined
        ? undefined
        : `${window.location.origin}${window.location.pathname}`,
    );
    if (account.value.isAuthenticated) {
      await loadProfile();
    } else {
      authInfo.value = $t('account.signUpSent');
    }
  } catch (error) {
    authError.value =
      error instanceof Error && error.message
        ? error.message
        : $t('account.authError');
  } finally {
    authBusy.value = false;
  }
}

async function handleResetPassword(userEmail: string) {
  if (!account.value?.requestPasswordReset) return;
  authBusy.value = true;
  authError.value = '';
  authInfo.value = '';
  try {
    await account.value.requestPasswordReset(userEmail);
    authInfo.value = $t('account.resetSent');
  } catch (error) {
    authError.value =
      error instanceof Error && error.message
        ? error.message
        : $t('account.authError');
  } finally {
    authBusy.value = false;
  }
}

async function handleSignOut() {
  if (!account.value?.signOut) return;
  await account.value.signOut();
  fullName.value = '';
  avatarUrl.value = '';
  bio.value = '';
  email.value = '';
  userId.value = '';
  roles.value = [];
}

async function copyUserId() {
  if (!userId.value || !navigator.clipboard) return;
  await navigator.clipboard.writeText(userId.value);
  copied.value = true;
  kernel.events.notify('success', $t('account.copied'));
  setTimeout(() => {
    copied.value = false;
  }, 1600);
}

onMounted(async () => {
  if (account.value?.capabilities.inRecovery) {
    activeTab.value = 'security';
  }
  await loadProfile();
});
</script>

<template>
  <AccountAuthCard
    v-if="showAuthGate"
    :busy="authBusy"
    :can-reset="Boolean(account?.capabilities.passwordReset)"
    :error-message="authError"
    :info-message="authInfo"
    @reset="handleResetPassword"
    @sign-in="handleSignIn"
    @sign-up="handleSignUp"
  />

  <div
    v-else
    class="mx-auto w-full max-w-5xl flex flex-col gap-6 p-4 sm:p-6 lg:p-8"
  >
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3">
        <div
          v-if="account?.capabilities.authForms"
          class="flex items-center gap-2 pr-1 text-foreground"
        >
          <OperonGhostMark :size="20" />
          <span class="text-sm font-semibold tracking-tight">
            Operon <span class="font-normal text-muted-foreground">ID</span>
          </span>
        </div>
        <Button v-else variant="ghost" size="icon-sm" @click="router.back()">
          <ArrowLeft />
        </Button>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <span>{{ $t('account.breadcrumbSettings') }}</span>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                {{ $t('account.personalProfile') }}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div class="flex items-center gap-2">
        <Button v-if="returnToUrl" as-child variant="outline" size="sm">
          <a :href="returnToUrl">
            <span>{{ $t('account.backToApp') }}</span>
            <ExternalLink data-icon="inline-end" class="size-3.5" />
          </a>
        </Button>
        <OperonEcosystemSwitcher
          v-if="account?.capabilities.authForms"
          :apps="ecosystemApps"
          :aria-label="$t('account.ecosystemAria')"
          :current-badge-label="$t('account.ecosystemCurrent')"
          :footer-link="{
            label: $t('account.ecosystemPortfolio'),
            url: OPERON_PORTFOLIO_URL,
          }"
          :heading="$t('account.ecosystemHeading')"
          trigger-size="icon-sm"
          trigger-variant="outline"
        />
      </div>
    </div>

    <div
      class="rounded-xl border border-border/60 bg-card p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
    >
      <div class="flex items-center gap-4 sm:gap-5">
        <Avatar class="size-16 sm:size-20 border border-border/60">
          <AvatarImage v-if="avatarUrl" :src="avatarUrl" class="object-cover" />
          <AvatarFallback
            class="bg-muted text-foreground font-semibold text-lg"
          >
            {{ initials }}
          </AvatarFallback>
        </Avatar>

        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2 flex-wrap">
            <h1
              class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
            >
              {{ fullName || $t('account.defaultName') }}
            </h1>
            <Badge v-if="isSuperadmin" variant="secondary">
              {{ $t('account.superadminBadge') }}
            </Badge>
            <Badge variant="outline">{{ $t('account.active') }}</Badge>
          </div>

          <div
            class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"
          >
            <span v-if="email" class="flex items-center gap-1">
              <Mail class="size-3.5" />
              <span>{{ email }}</span>
            </span>
            <span v-if="email && userId" class="hidden sm:inline">•</span>
            <span v-if="userId" class="flex items-center gap-1 font-mono">
              UID: {{ userId.slice(0, 12) }}...
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="size-5 text-muted-foreground hover:text-foreground"
                @click="copyUserId"
              >
                <Check v-if="copied" class="size-3.5" />
                <Copy v-else class="size-3.5" />
              </Button>
            </span>
          </div>
        </div>
      </div>

      <Button variant="outline" :disabled="loading" @click="loadProfile">
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': loading }"
        />
        <span>{{ $t('account.refresh') }}</span>
      </Button>
    </div>

    <div
      class="rounded-xl border border-border/60 bg-card p-5 sm:p-6 shadow-sm"
    >
      <Tabs v-model="activeTab" class="w-full">
        <TabsList class="flex flex-wrap w-fit mb-6">
          <TabsTrigger value="info">{{ $t('account.tabProfile') }}</TabsTrigger>
          <TabsTrigger value="security">
            {{ $t('account.tabSecurity') }}
          </TabsTrigger>
          <TabsTrigger value="workspace">
            {{ $t('account.tabWorkspace') }}
          </TabsTrigger>
          <TabsTrigger
            v-for="tab in extensionTabs"
            :key="tab.id"
            :value="tab.id"
          >
            {{ tab.label }}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info">
          <AccountProfileTab
            v-model:full-name="fullName"
            v-model:avatar-url="avatarUrl"
            v-model:bio="bio"
            :can-edit="Boolean(account?.capabilities.profileEdit)"
            :email="email"
            :saving="saving"
            @save="handleSaveProfile"
          />
        </TabsContent>

        <TabsContent value="security">
          <AccountSecurityTab
            :can-change-password="
              Boolean(
                account?.capabilities.passwordChange && account?.changePassword,
              )
            "
            :can-sign-out="Boolean(account?.signOut)"
            :in-recovery="Boolean(account?.capabilities.inRecovery)"
            :manage-url="manageUrlWithReturn"
            @change-password="handleChangePassword"
            @sign-out="handleSignOut"
          />
        </TabsContent>

        <TabsContent value="workspace">
          <AccountWorkspaceTab
            :active-workspace-id="kernel.workspace.activeId"
            :active-workspace-name="kernel.workspace.activeName"
            :can-navigate-workspaces="!account?.capabilities.authForms"
            @open-workspaces="kernel.events.navigate('/workspaces')"
          />
        </TabsContent>

        <TabsContent v-for="tab in extensionTabs" :key="tab.id" :value="tab.id">
          <component :is="tab.component" v-if="tab.component" />
          <div v-else-if="tab.href" class="max-w-2xl pt-2">
            <Button as-child variant="outline" size="sm">
              <a
                :href="tab.href"
                :rel="tab.external ? 'noopener noreferrer' : undefined"
                :target="tab.external ? '_blank' : undefined"
              >
                <span>{{ tab.label }}</span>
                <ExternalLink data-icon="inline-end" class="size-3.5" />
              </a>
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  </div>
</template>
