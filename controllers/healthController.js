import { healthService } from "../services/healthService.js";

export async function health(req, res) {
  const report = await healthService.check();
  res.set("Cache-Control", "no-store");
  res.status(report.database === "up" ? 200 : 503).json({ data: report });
}
