/**
 * Réduit les captures hors du fil principal : décoder et réduire une image entière prend des
 * dizaines de millisecondes, et le canevas en montre des centaines.
 */
import type { ThumbRequest, ThumbResult } from "./thumbs";

type Scope = {
  onmessage: ((event: MessageEvent<ThumbRequest>) => void) | null;
  postMessage: (message: ThumbResult) => void;
};
const scope = self as unknown as Scope;

async function shrink({ url, width }: ThumbRequest): Promise<Blob | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const image = await createImageBitmap(await res.blob(), {
    resizeWidth: width,
    resizeQuality: "high",
  });
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  image.close();
  // PNG : sans perte, le texte reste aussi net que dans la capture.
  return canvas.convertToBlob({ type: "image/png" });
}

scope.onmessage = ({ data }) => {
  shrink(data)
    .catch(() => null)
    .then((blob) => scope.postMessage({ url: data.url, blob }));
};
