import { certificateService } from "../services/certificateService.js";

export async function getByCode(req, res) {
  res.json({ data: await certificateService.getByCode(req.data.code) });
}
