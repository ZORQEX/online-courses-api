import { tmpdir } from "node:os";
import { join } from "node:path";
import { requireTestDatabase } from "./requireTestDatabase.js";

requireTestDatabase();

// Загруженные в тестах обложки не смешиваются с настоящими.
process.env.UPLOAD_DIR = join(tmpdir(), "online-courses-test-uploads");
process.env.CORS_ORIGINS = "http://localhost:5500";
process.env.MAIL_TRANSPORT = "memory";
delete process.env.SMTP_HOST;
