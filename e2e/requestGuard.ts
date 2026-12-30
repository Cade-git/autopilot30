import type { APIRequestContext } from "@playwright/test";
import { smokeBaseUrl } from "./env";
import { fetchTargetOrigin } from "./guards";

const WRITE_METHODS = new Set(["post", "put", "patch", "delete"]);

/** Read-only wrapper used by the smoke fixtures. Specs must not build their own request contexts. */
export function scopedRequest(
  inner: APIRequestContext,
  blocked: string[],
  baseURL = smokeBaseUrl(),
  secret?: string,
): APIRequestContext {
  const origin = new URL(baseURL).origin;
  const call = (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
    fetchTargetOrigin(inner, new URL(url, baseURL).toString(), origin, secret, options);
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && WRITE_METHODS.has(prop)) {
        return (url: string) => {
          const absolute = new URL(url, baseURL).toString();
          blocked.push(`${prop.toUpperCase()} ${absolute}`);
          throw new Error(`Read-only smoke blocked ${prop.toUpperCase()} ${absolute}`);
        };
      }
      if (prop === "get" || prop === "head") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
          call(url, { ...options, method: prop.toUpperCase() });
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
