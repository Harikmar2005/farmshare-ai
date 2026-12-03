import fs from "fs";
import os from "os";
import path from "path";

export default function setup() {
  const dbPath = path.join(os.tmpdir(), `farmshare-vitest-${process.pid}-${Date.now()}.db`);
  process.env.FARMSHARE_DB_PATH = dbPath;
  process.env.DISABLE_RATE_LIMIT = "true";

  return () => {
    for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      const target = `${dbPath}${suffix}`;
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // Ignore cleanup errors on already-removed temp files
        }
      }
    }
  };
}
