# @operon/kernel

Typed boundary between `apps/workbench` (`KERNEL_INJECTION_KEY`) and micro-apps (`useKernel()`, `createMockKernel()`, `KernelApiError`). Micro-apps consume auth, HTTP clients, and host events exclusively through `src/types.ts` without importing workbench internals.

See [Architecture](../../../docs/console/ARCHITECTURE.md).
