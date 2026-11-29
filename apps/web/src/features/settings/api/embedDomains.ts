import { apiRequest } from "@/lib/api";

/** The websites allowed to show this account's public videos. */
export function getEmbedDomains(signal?: AbortSignal) {
  return apiRequest<{ domains: string[] }>("/account/embed-domains", { signal });
}

/** Replaces the list. The server cleans up each address and returns what it saved. */
export function saveEmbedDomains(domains: string[], signal?: AbortSignal) {
  return apiRequest<{ domains: string[] }>("/account/embed-domains", {
    method: "PUT",
    body: { domains },
    signal,
  });
}
