import { runChecks } from "@/lib/alerting";
import { handle } from "@/lib/api";

export const POST = () => handle(async () => ({ count: (await runChecks()).length }));
