export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateServerStartupEnv } = await import("@flux/core");
    validateServerStartupEnv(process.env);
  }
}
