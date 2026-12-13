import React, { useState, useRef, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Camera, Sparkles, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { blobToFile, preScaleImage } from '../../lib/imageOptimizer';
import { ImageCropperModal } from './ImageCropperModal';
import { CameraCaptureModal } from './CameraCaptureModal';

export interface ImageUploadProps {
  value?: string | null;
  onChange: (file: File, previewUrl: string) => void;
  onRemove?: () => void;
  disabled?: boolean;
  label?: string;
  title?: string;
  defaultAspect?: number;
  filePrefix?: string;
  className?: string;
  previewClassName?: string;
  extraActions?: React.ReactNode;
  bottomContent?: React.ReactNode;
  hideStudioButton?: boolean;
}

export const ImageUpload: React.FC<ImageUploadProps> = ({
  value,
  onChange,
  onRemove,
  disabled = false,
  label = 'Añadir Foto',
  title = 'Studio de Imágenes',
  defaultAspect = 1,
  filePrefix = 'image',
  className = '',
  previewClassName = 'w-32 h-32',
  extraActions,
  bottomContent,
  hideStudioButton = false,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isCropperOpen, setIsCropperOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Limpiar cualquier pwa-action-sheet residual si existiera en el DOM
    const orphanSheet = document.querySelector('pwa-action-sheet');
    if (orphanSheet) {
      orphanSheet.remove();
    }
    return () => {
      if (selectedImage && selectedImage.startsWith('blob:')) {
        URL.revokeObjectURL(selectedImage);
      }
    };
  }, [selectedImage]);

  const isHeicBlob = async (blob: Blob): Promise<boolean> => {
    const fileName = (blob as File).name || '';
    const extension = fileName.split('.').pop()?.toLowerCase();
    if (
      blob.type === 'image/heic' ||
      blob.type === 'image/heif' ||
      extension === 'heic' ||
      extension === 'heif'
    ) {
      return true;
    }
    try {
      const headerBuffer = await blob.slice(0, 16).arrayBuffer();
      const headerStr = String.fromCharCode(...new Uint8Array(headerBuffer));
      return /ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/i.test(headerStr);
    } catch {
      return false;
    }
  };

  const processAndOpenCropper = async (file: File | Blob) => {
    let fileToProcess = file;

    // Soporte para formato HEIC / HEIF (iPhone / Android galería sin extensión)
    if (await isHeicBlob(file)) {
      setIsConverting(true);
      const toastId = toast.loading('Convirtiendo formato de iPhone...');
      try {
        const { default: heic2any } = await import('heic2any');
        const converted = await heic2any({
          blob: file,
          toType: 'image/jpeg',
          quality: 0.8,
        });
        fileToProcess = Array.isArray(converted) ? converted[0] : converted;
        toast.success('Imagen convertida', { id: toastId });
      } catch (err) {
        console.error('Error al convertir HEIC:', err);
        toast.error('No se pudo convertir el formato HEIC', { id: toastId });
      } finally {
        setIsConverting(false);
      }
    }

    // Pre-escalar si la imagen es gigante antes de pasar al recortador/studio
    try {
      fileToProcess = await preScaleImage(fileToProcess, 1200);
    } catch (scaleErr) {
      console.warn('Pre-escalado omitido:', scaleErr);
    }

    if (selectedImage && selectedImage.startsWith('blob:')) {
      URL.revokeObjectURL(selectedImage);
    }

    const url = URL.createObjectURL(fileToProcess);
    setSelectedImage(url);
    setIsCropperOpen(true);
  };

  const handleSelectImage = async () => {
    if (disabled || isConverting) return;

    // Solo usar Capacitor Camera en plataformas móviles nativas (Android/iOS app instalada)
    if (Capacitor.isNativePlatform()) {
      try {
        const image = await CapCamera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: CameraResultType.Uri,
          source: CameraSource.Prompt,
          promptLabelHeader: label,
          promptLabelPhoto: 'Elegir de la Galería',
          promptLabelPicture: 'Tomar Foto',
          promptLabelCancel: 'Cancelar',
        });

        if (image.webPath) {
          const response = await fetch(image.webPath);
          const blob = await response.blob();
          await processAndOpenCropper(blob);
        }
      } catch (err: any) {
        const msg = String(err?.message || err || '').toLowerCase();
        // Si el usuario canceló explícitamente, respetamos la cancelación
        if (msg.includes('cancel') || msg.includes('dismiss')) {
          return;
        }
        console.warn('Cámara nativa no disponible, recurriendo al selector de archivos:', err);
        fileInputRef.current?.click();
      }
      return;
    }

    // En navegador Web / Desktop / PWA:
    // Abrir directamente el selector de archivos del navegador nativo.
    // Esto se puede cerrar/cancelar limpiamente con Cancelar, Esc o haciendo clic fuera.
    fileInputRef.current?.click();
  };

  const handleTakePhoto = async () => {
    if (disabled || isConverting) return;

    if (Capacitor.isNativePlatform()) {
      try {
        const image = await CapCamera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: CameraResultType.Uri,
          source: CameraSource.Camera,
        });

        if (image.webPath) {
          const response = await fetch(image.webPath);
          const blob = await response.blob();
          await processAndOpenCropper(blob);
        }
      } catch (err: any) {
        const msg = String(err?.message || err || '').toLowerCase();
        if (msg.includes('cancel') || msg.includes('dismiss')) {
          return;
        }
        console.warn('Cámara nativa no disponible, recurriendo al selector con captura:', err);
        cameraInputRef.current?.click();
      }
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      setIsCameraOpen(true);
    } else {
      cameraInputRef.current?.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      await processAndOpenCropper(selectedFile);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleCropComplete = (croppedBlob: Blob) => {
    const croppedFile = blobToFile(croppedBlob, `${filePrefix}_${Date.now()}.jpg`);
    const newPreview = URL.createObjectURL(croppedBlob);
    onChange(croppedFile, newPreview);
    setIsCropperOpen(false);
  };

  const openStudio = () => {
    if (selectedImage) {
      setIsCropperOpen(true);
    } else if (value) {
      setSelectedImage(value);
      setIsCropperOpen(true);
    }
  };

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div className={`relative group ${previewClassName.includes('w-full') ? 'w-full' : ''}`}>
        <div
          className={`${previewClassName} rounded-2xl bg-surface-hover border-2 border-dashed border-border flex items-center justify-center relative overflow-hidden transition-colors ${
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-[var(--accent)]/50'
          }`}
          onClick={handleSelectImage}
        >
          {value ? (
            <img src={value} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-gray-500 group-hover:text-[var(--accent)]">
              {isConverting ? (
                <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
              ) : (
                <Camera size={32} />
              )}
              <span className="text-[10px] font-bold uppercase tracking-widest text-center px-1">
                {isConverting ? 'Convirtiendo...' : label}
              </span>
            </div>
          )}
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/jpeg,image/jpg,image/png,image/heic,image/heif,image/*"
            onChange={handleFileChange}
            disabled={disabled || isConverting}
          />
          <input
            type="file"
            ref={cameraInputRef}
            className="hidden"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            disabled={disabled || isConverting}
          />
        </div>

        {value && onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="absolute -top-2 -right-2 p-1.5 bg-black/80 hover:bg-red-500 rounded-full text-white shadow-lg transition-all active:scale-90 z-10"
            title="Quitar foto"
            disabled={disabled}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Botones de acción / Studio / Cámara / Extras */}
      <div className="mt-3 flex flex-wrap gap-2 items-center justify-center">
        <button
          type="button"
          onClick={handleTakePhoto}
          disabled={disabled || isConverting}
          className="flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-bold bg-surface-hover border border-border hover:border-[var(--accent)]/50 hover:text-[var(--accent)] text-primary active:scale-95 transition-all disabled:opacity-50"
          title="Tomar foto con la cámara"
        >
          <Camera size={13} />
          <span>Tomar foto</span>
        </button>

        {value && !hideStudioButton && (
          <button
            type="button"
            onClick={openStudio}
            disabled={disabled}
            className="flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-bold bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-400 active:scale-95 transition-all"
            title="Editar, recortar y optimizar formato/megapíxeles"
          >
            <Sparkles size={13} className="text-emerald-400" />
            <span>Studio de Imagen 🎨</span>
          </button>
        )}

        {extraActions}
      </div>

      {bottomContent}

      {isCameraOpen && (
        <CameraCaptureModal
          isOpen={isCameraOpen}
          onClose={() => setIsCameraOpen(false)}
          onCapture={async (blob) => {
            setIsCameraOpen(false);
            await processAndOpenCropper(blob);
          }}
          onFallbackToFile={() => fileInputRef.current?.click()}
        />
      )}

      {isCropperOpen && (
        <ImageCropperModal
          isOpen={isCropperOpen}
          onClose={() => setIsCropperOpen(false)}
          image={selectedImage || value || null}
          onCropComplete={handleCropComplete}
          title={title}
          defaultAspect={defaultAspect}
        />
      )}
    </div>
  );
};
