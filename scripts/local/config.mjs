export function databaseSettings(env) {
  const parse = (value) => {
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new Error("Configure URLs locais de teste.");
    }
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost"].includes(url.hostname) ||
      url.port !== "55322" ||
      url.pathname !== "/postgres" ||
      url.searchParams.get("schema") !== "test" ||
      url.searchParams.getAll("schema").length !== 1 ||
      [...url.searchParams.keys()].some((key) => key !== "schema") ||
      url.username !== "postgres" ||
      !url.password
    ) {
      throw new Error(
        "Exigido PostgreSQL local: porta 55322, banco postgres, schema test e credencial local.",
      );
    }
    return url;
  };
  const url = parse(env.TEST_DATABASE_URL);
  const direct = parse(env.TEST_DIRECT_URL);
  if (url.password !== direct.password)
    throw new Error("Credenciais de teste divergem.");
  if (
    env.POSTGRES_PASSWORD &&
    env.POSTGRES_PASSWORD !== decodeURIComponent(url.password)
  ) {
    throw new Error("POSTGRES_PASSWORD e URLs de teste divergem.");
  }
  const password = decodeURIComponent(url.password);
  if (/[\r\n']/.test(password))
    throw new Error(
      "A senha local não pode conter apóstrofo ou quebra de linha.",
    );
  return { password, url };
}
