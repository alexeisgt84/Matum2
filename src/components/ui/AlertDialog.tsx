import React, { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';

interface AlertDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: string;
  details?: string;
  closeLabel?: string;
  zIndex?: string;
}

/**
 * Alerta personalizada centrada en pantalla para mostrar errores detallados con botón de cierre.
 */
export const AlertDialog: React.FC<AlertDialogProps> = ({
  isOpen,
  onClose,
  title,
  message,
  details,
  closeLabel = 'Cerrar',
  zIndex = 'z-[80]',
}) => {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      zIndex={zIndex}
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          {closeLabel}
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl shrink-0 bg-danger/10 text-danger">
            <AlertCircle size={20} />
          </div>
          <p className="text-primary text-xs sm:text-sm leading-relaxed whitespace-pre-line">
            {message}
          </p>
        </div>

        {details && (
          <div className="border border-border rounded-xl bg-background/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium text-secondary hover:text-primary transition-colors"
            >
              <span>Detalles técnicos del fallo</span>
              {showDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showDetails && (
              <div className="px-3 pb-2.5 pt-1 border-t border-border/60 text-[11px] text-secondary font-mono whitespace-pre-wrap break-words leading-relaxed max-h-40 overflow-y-auto">
                {details}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
