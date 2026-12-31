import { useEffect, useState, type FC } from "react";
import { canShrink, requestThumb, thumbOf } from "../libs/thumbs";

type Props = {
  url: string;
  /** Largeur en px CSS de la capture. */
  width: number;
  /** Vue de loin : une vignette suffit. */
  small: boolean;
};

/**
 * Image d'une capture : sa vignette vue de loin, l'image entière vue de près. La vignette reste
 * dessous : pas d'emplacement vide pendant que l'image entière se charge.
 */
export const ShotImage: FC<Props> = ({ url, width, small }) => {
  const [thumb, setThumb] = useState(() => ({ url, src: thumbOf(url) }));
  const [failed, setFailed] = useState<string | null>(null);
  const wanted = small && failed !== url && canShrink(url);
  const upToDate = thumb.url === url && Boolean(thumb.src);
  // Zoom arrière, ou image refaite : l'image entière reste jusqu'à ce que sa vignette soit prête.
  const [full, setFull] = useState(!wanted);
  if (!wanted && !full) setFull(true);
  if (wanted && upToDate && full) setFull(false);

  useEffect(() => {
    if (!wanted || upToDate) return;
    return requestThumb(url, width, (src) => {
      if (src) setThumb({ url, src });
      else setFailed(url);
    });
  }, [url, width, wanted, upToDate]);

  // <img> et non next/image : fichier servi au runtime par le serveur du rapport.
  return (
    <>
      {thumb.src && <img src={thumb.src} alt="" draggable={false} />}
      {full && <img src={url} alt="" draggable={false} decoding="async" loading="lazy" />}
    </>
  );
};
