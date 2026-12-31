import { useRef, useEffect } from "react";
import L from "leaflet";
export function Preview({ src, close }: { src: string; close: () => void }) {
  const host = useRef<HTMLDivElement>(null),
    fit = useRef(() => {});
  useEffect(() => {
    const el = host.current!,
      img = new Image();
    const map = L.map(el, {
      crs: L.CRS.Simple,
      minZoom: -10,
      maxZoom: 3,
      zoomSnap: 0,
      zoomDelta: 0.5,
      attributionControl: false,
    });
    img.onload = () => {
      const bounds = L.latLngBounds(
        [0, 0],
        [img.naturalHeight, img.naturalWidth],
      );
      L.imageOverlay(src, bounds).addTo(map);
      fit.current = () => {
        map.invalidateSize();
        map.fitBounds(bounds, { animate: false, padding: [6, 6] });
      };
      fit.current();
    };
    img.src = src;
    const observer = new ResizeObserver(() => fit.current());
    observer.observe(el);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => {
      img.onload = null;
      observer.disconnect();
      window.removeEventListener("keydown", key);
      map.remove();
    };
  }, [src]);
  return (
    <div className="sheetPreview" role="dialog" aria-label="Vista del plano">
      <div className="bar">
        <button onClick={() => fit.current()}>Ajustar a pantalla</button>
        <button onClick={close}>Cerrar</button>
      </div>
      <div className="viewer" ref={host} />
    </div>
  );
}
