import { ConfigError } from "@flux/core";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateServerStartupEnv } = await import("@flux/core");
    try {
      validateServerStartupEnv(process.env);
    } catch (error) {
      if (error instanceof ConfigError) {
        // Log once at startup without crashing Next.js server init so /api/health
        // continues responding even when CoinGecko or DB variables are absent.
        console.error(error.message);
        return;
      }
      throw error;
    }
  }
}
