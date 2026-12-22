import { Camera, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { extractDriverCodeFromQr } from '../../lib/telebirrBridge';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (driverCode: string) => void;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function QrScannerModal({
  open,
  onClose,
  onDetected,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.BarcodeDetector
    ) {
      setError(
        'Camera QR detection is not supported in this browser. Enter the 6-digit Driver ID below or open inside Telebirr SuperApp.',
      );
      return;
    }

    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((media) => {
        if (!active) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = media;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        void video.play();

        const scanFrame = async () => {
          if (!active || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const results = await detector.detect(videoRef.current);
              for (const item of results) {
                const code = extractDriverCodeFromQr(item.rawValue || '');
                if (code) {
                  active = false;
                  stream?.getTracks().forEach((t) => t.stop());
                  onDetected(code);
                  return;
                }
              }
            } catch {
              // Ignore single-frame detection errors
            }
          }
          rafId = window.requestAnimationFrame(() => void scanFrame());
        };
        rafId = window.requestAnimationFrame(() => void scanFrame());
      })
      .catch(() => {
        if (active) {
          setError(
            'Camera permission was denied or unavailable. Enter the Driver ID manually.',
          );
        }
      });

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onDetected]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Camera className="h-4.5 w-4.5 text-[#FDB82B]" />
            <span>Scan Driver QR Sticker</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {error ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed font-medium text-amber-950">
              {error}
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-2xl bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                className="aspect-square w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-[#FDB82B]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
