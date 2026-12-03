'use client';

import { Camera, Check, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Boton } from '@/components/ui/button';
import { Aviso } from '@/components/ui/form';

/** Phones and tablets: their own camera app opens from a file input with `capture`. */
export const tieneCamaraNativa = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

function explicarError(error: unknown): string {
  const nombre = (error as { name?: string }).name;
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
    return 'El navegador no tiene permiso para usar la cámara. Actívalo en el ícono del candado, junto a la dirección de la página, y vuelve a intentarlo, o usa “Adjuntar archivo”.';
  }
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') {
    return 'No encontramos una cámara en este equipo. Usa “Adjuntar archivo” para subir la foto.';
  }
  if (nombre === 'NotReadableError') {
    return 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.';
  }
  return 'No pudimos abrir la cámara. Vuelve a intentarlo o usa “Adjuntar archivo”.';
}

function nombreFoto(fecha: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `foto-${fecha.getFullYear()}${p(fecha.getMonth() + 1)}${p(fecha.getDate())}-${p(fecha.getHours())}${p(fecha.getMinutes())}${p(fecha.getSeconds())}.jpg`;
}

/**
 * Computer webcam: live preview, capture, then "Usar esta foto" or "Tomar otra".
 * The camera turns off as soon as the window closes.
 */
export function CamaraFoto({
  onFoto,
  onCerrar,
}: {
  onFoto: (archivo: File) => void;
  onCerrar: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const [foto, setFoto] = useState<{ archivo: File; url: string } | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
    let stream: MediaStream | null = null;
    let cancelado = false;
    const abrir = navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
      : Promise.reject(Object.assign(new Error('sin mediaDevices'), { name: 'SecurityError' }));
    abrir
      .then((s) => {
        if (cancelado) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
        setLista(true);
      })
      .catch((e: unknown) => {
        if (!cancelado) setError(explicarError(e));
      });
    return () => {
      cancelado = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(
    () => () => {
      if (foto) URL.revokeObjectURL(foto.url);
    },
    [foto],
  );

  function capturar() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('No pudimos tomar la foto. Vuelve a intentarlo.');
          return;
        }
        const ahora = new Date();
        const archivo = new File([blob], nombreFoto(ahora), {
          type: 'image/jpeg',
          lastModified: ahora.getTime(),
        });
        setFoto({ archivo, url: URL.createObjectURL(blob) });
      },
      'image/jpeg',
      0.9,
    );
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onCerrar}
      aria-labelledby="camara-titulo"
      className="w-[min(96vw,720px)] rounded-[var(--radius-tarjeta)] border-[1.5px] border-linea bg-blanco p-0 text-ink shadow-[var(--shadow-tarjeta)] backdrop:bg-navy/60"
    >
      <div className="flex items-center justify-between gap-4 border-b-[1.5px] border-linea px-5 py-3">
        <h2 id="camara-titulo" className="etiqueta text-sm text-teal-profundo">
          Tomar foto
        </h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar la cámara"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-texto-secundario hover:text-ink"
        >
          <X aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>

      <div className="flex flex-col gap-4 p-5">
        {error ? (
          <Aviso tono="error">{error}</Aviso>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-navy">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Vista de la cámara"
              className={foto ? 'hidden' : 'aspect-video w-full object-contain'}
            />
            {foto && (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the photo just taken
              <img
                src={foto.url}
                alt="Foto tomada"
                className="aspect-video w-full object-contain"
              />
            )}
            {!lista && !foto && (
              <p className="absolute inset-0 flex items-center justify-center text-navy-texto">
                Abriendo la cámara…
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          {foto ? (
            <>
              <Boton
                type="button"
                variante="secundario"
                onClick={() => setFoto(null)}
                icono={<RotateCcw aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              >
                Tomar otra
              </Boton>
              <Boton
                type="button"
                onClick={() => {
                  onFoto(foto.archivo);
                  dialogRef.current?.close();
                }}
                icono={<Check aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              >
                Usar esta foto
              </Boton>
            </>
          ) : (
            !error && (
              <Boton
                type="button"
                disabled={!lista}
                onClick={capturar}
                icono={<Camera aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              >
                Capturar
              </Boton>
            )
          )}
        </div>
      </div>
    </dialog>
  );
}
