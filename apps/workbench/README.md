# @operon/workbench

Host web console and Tauri desktop workbench. Owns auth, session, layouts, top-level routing, access guards, desktop adapters (`src/adapter/desktop`), and the `@operon/kernel` runtime.

```sh
pnpm dev:workbench  # Web (port 5320)
pnpm dev:desktop    # Tauri desktop
```

See [Architecture](../../../docs/console/ARCHITECTURE.md) and [Development](../../../docs/console/DEVELOPMENT.md).
