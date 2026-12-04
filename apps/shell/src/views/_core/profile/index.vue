<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useAsyncAction } from '@operon/common-ui';
import { $t } from '@operon/locales';
import { useUserStore } from '@operon/stores';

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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  Check,
  Copy,
  Mail,
  RefreshCw,
  Save,
  User,
} from '@lucide/vue';

import { getActiveWorkspaceId, getCurrentUser, updateUserProfile } from '#/api';
import { useClipboard } from '#/composables';

import ProfileSecurityTab from './components/profile-security-tab.vue';
import ProfileWorkspaceTab from './components/profile-workspace-tab.vue';

defineOptions({ name: 'Profile' });

const router = useRouter();
const userStore = useUserStore();

const { executeAction: runFetchProfile, isLoading: loading } = useAsyncAction();
const { executeAction: runSaveProfile, isLoading: savingProfile } =
  useAsyncAction();

const { copyToClipboard, isCopied } = useClipboard();

// Form states
const fullName = ref('');
const avatarUrl = ref('');
const bio = ref('');
const email = ref('');
const userId = ref('');

// Active Workspace ID
const activeWorkspaceId = ref('');

// User initials for avatar fallback
const initials = computed(() => {
  if (!fullName.value) return 'OP';
  const parts = fullName.value.trim().split(/\s+/);
  if (parts.length >= 2) {
    const first = parts[0]?.[0] || '';
    const last = parts[parts.length - 1]?.[0] || '';
    return (first + last).toUpperCase();
  }
  return fullName.value.slice(0, 2).toUpperCase();
});

const isSuperadmin = computed(() =>
  Boolean(userStore.userInfo?.roles?.includes('superadmin')),
);

async function fetchProfile() {
  await runFetchProfile(
    async () => {
      const res = await getCurrentUser();
      if (res) {
        fullName.value = res.realName || '';
        avatarUrl.value = res.avatar || '';
        bio.value = res.bio || '';
        email.value = res.email || '';
        userId.value = res.userId || '';
      }
    },
    {
      errorFallback: $t('profile.loadProfileError', { error: '' }),
      tracking: { action: 'fetchProfile', view: 'Profile' },
    },
  );
}

async function handleSaveProfile() {
  if (!userId.value) return;
  await runSaveProfile(
    async () => {
      await updateUserProfile({
        avatar_url: avatarUrl.value,
        full_name: fullName.value,
        introduction: bio.value,
      });
      userStore.setUserInfo({
        avatar: avatarUrl.value,
        bio: bio.value,
        email: email.value,
        realName: fullName.value,
        roles: userStore.userInfo?.roles ?? [],
        userId: userId.value,
        username: email.value || userStore.userInfo?.username || fullName.value,
      });
    },
    {
      errorFallback: $t('profile.saveProfileError', { error: '' }),
      success: $t('profile.saveProfileSuccess'),
      tracking: { action: 'handleSaveProfile', view: 'Profile' },
    },
  );
}

onMounted(async () => {
  activeWorkspaceId.value = getActiveWorkspaceId();
  await fetchProfile();
});
</script>

<template>
  <div class="mx-auto w-full max-w-5xl flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
    <!-- Breadcrumb / Back button -->
    <div class="flex items-center gap-3">
      <Button variant="ghost" size="icon" class="size-8" @click="router.back()">
        <ArrowLeft class="size-4" />
      </Button>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <span>{{ $t('profile.settingsBreadcrumb') }}</span>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {{ $t('profile.personalProfile') }}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>

    <!-- Header Card: Minimalist Shadcn Style -->
    <div
      class="rounded-xl border border-border/60 bg-card p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
    >
      <div class="flex items-center gap-4 sm:gap-5">
        <!-- Avatar Preview -->
        <Avatar class="size-16 sm:size-20 border-2 border-border/60 shadow-sm">
          <AvatarImage v-if="avatarUrl" :src="avatarUrl" class="object-cover" />
          <AvatarFallback class="bg-primary/10 text-primary font-bold text-lg">
            {{ initials }}
          </AvatarFallback>
        </Avatar>

        <!-- User Info -->
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2 flex-wrap">
            <h1
              class="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
            >
              {{ fullName || $t('profile.defaultEngineerName') }}
            </h1>
            <Badge v-if="isSuperadmin" variant="secondary">
              {{ $t('profile.superAdminBadge') }}
            </Badge>
            <Badge variant="outline">
              <span class="mr-1.5 size-1.5 rounded-full bg-success"></span>
              {{ $t('common.active') }}
            </Badge>
          </div>

          <div class="flex flex-wrap items-center gap-3 text-muted-foreground">
            <span class="flex items-center gap-1">
              <Mail class="size-3.5" />
              <span>{{ email }}</span>
            </span>
            <span class="hidden sm:inline">•</span>
            <span class="flex items-center gap-1">
              UID: {{ userId.slice(0, 12) }}...
              <Button
                type="button"
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-foreground"
                @click="copyToClipboard(userId, 'User ID')"
              >
                <Check v-if="isCopied('User ID')" class="size-3 text-success" />
                <Copy v-else class="size-3" />
              </Button>
            </span>
          </div>
        </div>
      </div>

      <!-- Action Button -->
      <div>
        <Button
          variant="outline"
          class="flex items-center gap-1.5"
          :disabled="loading"
          @click="fetchProfile"
        >
          <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" />
          <span>{{ $t('common.refresh') }}</span>
        </Button>
      </div>
    </div>

    <!-- Tabs Container: Shadcn Slate Tabs -->
    <div
      class="rounded-xl border border-border/60 bg-card p-5 sm:p-6 shadow-sm"
    >
      <Tabs default-value="info" class="w-full">
        <TabsList class="grid w-full max-w-xs grid-cols-3 mb-6">
          <TabsTrigger value="info">{{ $t('profile.tabProfile') }}</TabsTrigger>
          <TabsTrigger value="security">
            {{ $t('profile.tabSecurity') }}
          </TabsTrigger>
          <TabsTrigger value="workspace">
            {{ $t('profile.tabWorkspace') }}
          </TabsTrigger>
        </TabsList>

        <!-- Tab 1: Personal profile -->
        <TabsContent value="info">
          <div class="max-w-2xl flex flex-col gap-5 pt-1">
            <div>
              <h3 class="text-base text-foreground">
                {{ $t('profile.personalProfile') }}
              </h3>
              <p class="text-muted-foreground">
                {{ $t('profile.personalProfileDesc') }}
              </p>
            </div>

            <FieldGroup class="w-full gap-4">
              <Field class="gap-1.5">
                <FieldLabel for="profile-full-name">
                  {{ $t('profile.fullName') }}
                </FieldLabel>
                <InputGroup class="h-10 w-full">
                  <InputGroupAddon>
                    <User class="size-4 text-muted-foreground" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="profile-full-name"
                    v-model="fullName"
                    :placeholder="$t('profile.fullNamePlaceholder')"
                  />
                </InputGroup>
              </Field>

              <Field class="gap-1.5">
                <FieldLabel for="profile-email">
                  {{ $t('profile.loginEmail') }}
                </FieldLabel>
                <InputGroup class="h-10 w-full bg-muted">
                  <InputGroupAddon>
                    <Mail class="size-4 text-muted-foreground" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="profile-email"
                    :model-value="email"
                    disabled
                  />
                </InputGroup>
                <FieldDescription>
                  {{ $t('profile.loginEmailHint') }}
                </FieldDescription>
              </Field>

              <Field class="gap-1.5">
                <FieldLabel for="profile-avatar">
                  {{ $t('profile.avatarUrl') }}
                </FieldLabel>
                <Input
                  id="profile-avatar"
                  v-model="avatarUrl"
                  placeholder="https://..."
                  class="h-10"
                />
              </Field>

              <Field class="gap-1.5">
                <FieldLabel for="profile-bio">
                  {{ $t('profile.bio') }}
                </FieldLabel>
                <Textarea
                  id="profile-bio"
                  v-model="bio"
                  :placeholder="$t('profile.bioPlaceholder')"
                  :rows="3"
                />
              </Field>

              <div>
                <Button
                  class="flex items-center gap-2 h-10 mt-1"
                  :disabled="savingProfile"
                  @click="handleSaveProfile"
                >
                  <Save data-icon="inline-start" />
                  <span>
                    {{
                      savingProfile
                        ? $t('profile.saving')
                        : $t('profile.saveChanges')
                    }}
                  </span>
                </Button>
              </div>
            </FieldGroup>
          </div>
        </TabsContent>

        <!-- Tab 2: Security -->
        <TabsContent value="security">
          <ProfileSecurityTab />
        </TabsContent>

        <!-- Tab 3: Workspace -->
        <TabsContent value="workspace">
          <ProfileWorkspaceTab :active-workspace-id="activeWorkspaceId" />
        </TabsContent>
      </Tabs>
    </div>
  </div>
</template>
