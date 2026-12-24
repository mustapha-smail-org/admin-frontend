import { handle } from "@/lib/api";
import { revokeAllSessions } from "@/lib/revocation";

export const POST = () => handle(() => revokeAllSessions());
