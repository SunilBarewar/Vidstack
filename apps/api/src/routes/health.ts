import { Router } from "express";

/** Resolves when every dependency needed to serve traffic is reachable; rejects otherwise. */
export type ReadinessCheck = () => Promise<void>;

export function healthRouter(checkReadiness: ReadinessCheck): Router {
  const router = Router();

  // Liveness: the process is up and the event loop responds. Never checks dependencies,
  // so a database outage doesn't make the orchestrator restart healthy processes.
  router.get("/live", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Readiness: safe to route traffic here.
  router.get("/ready", async (req, res) => {
    try {
      await checkReadiness();
      res.json({ status: "ok" });
    } catch (error) {
      req.log.warn({ err: error }, "readiness check failed");
      res.status(503).json({ status: "unavailable" });
    }
  });

  return router;
}
