import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/quiz */
export const quizManifest = {
  defaultPath: 'index',
  id: 'quiz',
  name: 'Quiz',
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:book-open-check',
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizIndex',
        path: 'index',
      },
      {
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizHub',
        path: 'hub',
        props: { initialTab: 'hub' },
      },
      {
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizPack',
        path: 'pack/:slug',
        props: { initialTab: 'hub' },
      },
      {
        component: () => import('./views/learn.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizLearn',
        path: 'learn/:id',
      },
      {
        component: () => import('./views/play.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizPlay',
        path: 'play/:id',
      },
      {
        component: () => import('./views/results.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          plugin: 'operon',
          title: t('page.quiz.title'),
        },
        name: 'QuizResults',
        path: 'results/:id',
      },
    ];
  },
  setupLocales: setupAppLocales,
};
