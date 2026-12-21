import { decode } from "./geometry";
self.onmessage = ({ data }: { data: string }) => {
  try {
    const buffer = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
    const parsed = decode(buffer);
    self.postMessage(parsed, { transfer: [buffer] });
  } catch {
    self.postMessage(null);
  }
};
