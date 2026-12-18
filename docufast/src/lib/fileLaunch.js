// Windows (Microsoft Store app / installed desktop app): "Open with DocuFast" on a PDF, photo or
// Word file. The browser hands the files to the app through window.launchQueue (manifest
// file_handlers). We keep them on this computer in the same place as "Share -> DocuFast" and the
// /print/share page opens with them, so the customer picks a shop exactly as for a shared file.
// Nothing is uploaded until the customer orders at a shop. Phones and normal browsers never get here.
import { putSharedFiles } from "@/lib/sharedFiles";

let resolveLaunch = null;
let launched = null;

export const hasFileLaunch = () => typeof window !== "undefined" && "launchQueue" in window && "LaunchParams" in window && "files" in window.LaunchParams.prototype;

if (hasFileLaunch()) {
  launched = new Promise((r) => { resolveLaunch = r; });
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) { resolveLaunch?.(0); return; }
    try {
      const files = await Promise.all(params.files.slice(0, 10).map((h) => h.getFile()));
      const n = await putSharedFiles(files);
      resolveLaunch?.(n);
    } catch {
      resolveLaunch?.(0);
    }
  });
}

// The /print/share page waits for opened files (at most a couple of seconds) before reading them.
export function waitForLaunchedFiles(ms = 2500) {
  if (!launched) return Promise.resolve(0);
  return Promise.race([launched, new Promise((r) => setTimeout(() => r(0), ms))]);
}
