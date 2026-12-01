import { env } from "../config/env.js";
import { TEST_CARDS } from "../services/bankSimulator.js";

// Открытые настройки для клиента. Секретов здесь нет.
export function config(req, res) {
  res.json({
    data: {
      mailPreviewUrl: env.mail.previewUrl || null,
      payments: {
        mode: "test",
        testCards: TEST_CARDS.map(({ number, brand, result }) => ({ number, brand, result }))
      }
    }
  });
}
