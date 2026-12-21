import { statfs } from "node:fs/promises";
import os from "node:os";
import { pct, type Check } from ".";

// Inside Docker, /proc/meminfo and the overlay root both report the host, so this reads the VPS.
export const serverCheck: Check = {
  key: "server",
  label: "Serveur",
  rule: "disque sous 85 % et plus de 10 % de mémoire disponible",
  async run() {
    const fs = await statfs("/");
    const disk = 1 - fs.bavail / fs.blocks;
    const freeMem = os.freemem() / os.totalmem();
    return {
      status: disk < 0.85 && freeMem > 0.1 ? "green" : "red",
      value: `disque ${pct(disk)}`,
      detail: `mémoire libre ${pct(freeMem)}, charge ${os.loadavg()[0].toFixed(1).replace(".", ",")} sur ${os.cpus().length} processeurs`,
    };
  },
};
