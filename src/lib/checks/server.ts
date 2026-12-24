import type { Reading } from "@/lib/check-defs";
import { statfs } from "node:fs/promises";
import os from "node:os";
import { percent, type Check } from "./shared";

// Inside Docker, /proc/meminfo and the overlay root both report the host, so this reads the VPS.
export const serverCheck: Check = {
  key: "server",
  async run(): Promise<Reading> {
    const fs = await statfs("/");
    return {
      values: { disk: percent(fs.blocks - fs.bavail, fs.blocks), memory: percent(os.freemem(), os.totalmem()) },
      detail: `charge ${os.loadavg()[0].toFixed(1).replace(".", ",")} sur ${os.cpus().length} processeurs`,
    };
  },
};
