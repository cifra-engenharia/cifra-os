import { loadEnvironment } from "../../scripts/environment.mjs";

loadEnvironment("test");

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL não foi definida em .env.");
}
