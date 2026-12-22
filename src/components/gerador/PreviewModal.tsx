import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { EmailFrame } from './EmailFrame';

interface PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The HTML that is exported, so what is seen here is what gets sent. */
  html: string;
  device: 'desktop' | 'mobile';
}

export const PreviewModal: React.FC<PreviewModalProps> = ({ isOpen, onClose, html, device }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div role="dialog" aria-modal="true" aria-label="Visualização do e-mail" className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">Visualização do e-mail</h2>
          <button type="button" onClick={onClose} aria-label="Fechar visualização" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto bg-slate-100 p-4"><EmailFrame html={html} initialDevice={device} title="Visualização fiel do e-mail" height="72vh" /></div>
      </div>
    </div>
  );
};
