import { Actor, log } from "apify";
import { runActorLogic } from "./core.mjs";

await Actor.init();

try {
  const input = (await Actor.getInput()) ?? {};
  const chargingManager = Actor.getChargingManager();
  const isMonetized = Boolean(chargingManager?.isMonetized);

  const summary = await runActorLogic(input, {
    pushData: (row) => Actor.pushData(row),
    charge: async ({ eventName, count }) => {
      if (!isMonetized) return { eventChargeLimitReached: false };
      return Actor.charge({ eventName, count });
    },
    log,
  });

  log.info("TrackPin run finished", summary);
} catch (err) {
  log.error(err instanceof Error ? err.message : String(err));
  await Actor.fail(err instanceof Error ? err.message : String(err));
}

await Actor.exit();
