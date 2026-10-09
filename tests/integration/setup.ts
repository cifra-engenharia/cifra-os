import { config } from "dotenv";

const result = config({ path: ".env.test.local", override: true });

if (result.error) {
  throw new Error("Não foi possível carregar .env.test.local.");
}

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL não foi definida em .env.test.local.");
}
