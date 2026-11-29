import { db } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "@/middleware/require-auth";
import { normalizeDomain } from "@/utils/domains";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";

const MAX_EMBED_DOMAINS = 50;

const embedDomainsSchema = z.object({
  domains: z
    .array(
      z
        .string()
        .max(300)
        .transform((value, ctx) => {
          const domain = normalizeDomain(value);
          if (!domain) {
            ctx.addIssue({ code: "custom", message: `"${value}" isn't a website address` });
            return z.NEVER;
          }
          return domain;
        }),
    )
    .max(MAX_EMBED_DOMAINS, `Add at most ${MAX_EMBED_DOMAINS} websites`),
});

export function accountRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  // The websites allowed to embed this account's public videos.
  router.get("/embed-domains", async (req, res) => {
    const account = await db.account.findUniqueOrThrow({
      where: { id: req.accountId! },
      select: { embedDomains: true },
    });
    sendSuccess(res, { message: "Embed domains", data: { domains: account.embedDomains } });
  });

  // Replaces the whole list. Addresses are cleaned up and de-duplicated before they're saved.
  router.put("/embed-domains", async (req, res) => {
    const { domains } = parse(embedDomainsSchema, req.body);
    const account = await db.account.update({
      where: { id: req.accountId! },
      data: { embedDomains: [...new Set(domains)] },
      select: { embedDomains: true },
    });
    sendSuccess(res, { message: "Embed domains saved", data: { domains: account.embedDomains } });
  });

  return router;
}
