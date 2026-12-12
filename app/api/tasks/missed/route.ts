import { moveMissedToToday } from "../../../../lib/queries";
import { route } from "../../../../lib/route";
import { getSettings } from "../../../../lib/settings";

/** Moves unfinished study blocks from earlier days onto today (see moveMissedToToday). */
export const POST = route(async () => ({ moved: await moveMissedToToday(await getSettings()) }));
