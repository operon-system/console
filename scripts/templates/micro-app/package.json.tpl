{
  "name": "@operon/__NAME__",
  "version": "0.1.0",
  "homepage": "https://github.com/operon-system/operon",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/operon-system/operon.git",
    "directory": "apps/__NAME__"
  },
  "license": "MIT",
  "author": "operon",
  "type": "module",
  "scripts": {
    "build": "vite build",
    "dev": "vite --port __PORT__ --host",
    "preview": "vite preview",
    "typecheck": "vue-tsc --noEmit --skipLibCheck"
  },
  "imports": {
    "#/*": "./src/*"
  },
  "exports": {
    ".": "./src/remote-entry.ts",
    "./remote-entry": "./src/remote-entry.ts",
    "./views/*": "./src/views/*"
  },
  "dependencies": {
    "@lucide/vue": "catalog:",
    "@operon-core/shadcn-ui": "workspace:*",
    "@operon/common-ui": "workspace:*",
    "@operon/kernel": "workspace:*",
    "@operon/layouts": "workspace:*",
    "@operon/locales": "workspace:*",
    "@operon/preferences": "workspace:*",
    "@operon/sdk": "workspace:*",
    "@operon/styles": "workspace:*",
    "@operon/types": "workspace:*",
    "pinia": "catalog:",
    "vue": "catalog:",
    "vue-router": "catalog:"
  },
  "devDependencies": {
    "@operon/vite-config": "workspace:*",
    "vite": "catalog:",
    "vue-tsc": "catalog:"
  }
}
