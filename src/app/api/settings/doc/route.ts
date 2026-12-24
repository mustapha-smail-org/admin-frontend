import { handle, jsonBody } from "@/lib/api";
import { isDocName, saveAdminDoc } from "@/lib/settings-db";

export const POST = (request: Request) => handle(async () => {
  const { name, value } = await jsonBody(request);
  if (!isDocName(name)) throw new Error("invalid name");
  await saveAdminDoc(name, value);
});
