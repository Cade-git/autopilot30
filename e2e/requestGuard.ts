import type { APIRequestContext } from "@playwright/test";
import { fetchTargetOrigin } from "./guards";

const WRITE_METHODS = new Set(["post", "put", "patch", "delete"]);

/** Same write block as the smoke request fixture, for local self-tests. */
export function scopedRequestForTest(inner: APIRequestContext, baseURL: string, blocked: string[]): APIRequestContext {
  const origin = new URL(baseURL).origin;
  const call = (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
    fetchTargetOrigin(inner, new URL(url, baseURL).toString(), origin, undefined, options);
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && WRITE_METHODS.has(prop)) {
        return (url: string) => {
          const absolute = new URL(url, baseURL).toString();
          blocked.push(`${prop.toUpperCase()} ${absolute}`);
          throw new Error(`Read-only smoke blocked ${prop.toUpperCase()} ${absolute}`);
        };
      }
      if (prop === "fetch") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) => {
          const method = (options?.method ?? "GET").toUpperCase();
          if (method !== "GET" && method !== "HEAD") {
            const absolute = new URL(url, baseURL).toString();
            blocked.push(`${method} ${absolute}`);
            throw new Error(`Read-only smoke blocked ${method} ${absolute}`);
          }
          return call(url, options);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
