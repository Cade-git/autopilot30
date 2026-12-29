/** Optional local browser runner. CI typecheck should not require Playwright to be installed. */
declare module "playwright" {
  export const webkit: {
    launch: () => Promise<{
      newContext: (options: object) => Promise<{ newPage: () => Promise<unknown> }>;
      close: () => Promise<void>;
    }>;
  };
  export const devices: Record<string, object>;
}
