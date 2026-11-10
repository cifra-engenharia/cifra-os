export function validateDockerSettings(env) {
  try {
    const auth = new URL(env.AUTH_DATABASE_URL);
    if (
      !["postgres:", "postgresql:"].includes(auth.protocol) ||
      auth.hostname !== "db" ||
      auth.port !== "5432" ||
      auth.pathname !== "/cifra_auth" ||
      auth.username !== "cifra_auth" ||
      !env.AUTH_DB_PASSWORD ||
      decodeURIComponent(auth.password) !== env.AUTH_DB_PASSWORD ||
      auth.search !== "?search_path=auth" ||
      auth.hash ||
      !env.JWT_SECRET
    )
      throw new Error();
    for (const value of [env.DATABASE_URL, env.DIRECT_URL]) {
      const url = new URL(value);
      if (
        !env.POSTGRES_PASSWORD ||
        decodeURIComponent(url.password) !== env.POSTGRES_PASSWORD
      )
        throw new Error();
    }
  } catch {
    throw new Error(
      "Docker exige Auth em db:5432/cifra_auth e senhas locais consistentes. Nenhum serviço foi iniciado.",
    );
  }
}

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
