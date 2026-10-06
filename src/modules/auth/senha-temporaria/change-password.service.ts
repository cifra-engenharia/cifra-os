type Dependencies = {
  validatePassword(password: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  complete(): Promise<void>;
};

export async function changeMandatoryPassword(
  input: { password: string; confirmation: string },
  dependencies: Dependencies,
): Promise<void> {
  if (!input.password || input.password !== input.confirmation) {
    throw new Error("Senha e confirmação devem coincidir.");
  }
  await dependencies.validatePassword(input.password);
  await dependencies.updatePassword(input.password);
  await dependencies.complete();
}
