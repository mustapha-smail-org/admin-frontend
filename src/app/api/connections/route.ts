import { handle } from "@/lib/api";
import { isConnection } from "@/lib/connection-types";
import { testConnection } from "@/lib/connections";

export const GET = (request: Request) => handle(async () => {
  const key = new URL(request.url).searchParams.get("key");
  if (!isConnection(key)) throw new Error("invalid key");
  return testConnection(key);
});
