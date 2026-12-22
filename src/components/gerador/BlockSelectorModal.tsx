import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { BlockPalette, type BlockPaletteProps } from './BlockPalette';

interface BlockSelectorModalProps extends BlockPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

/** The same palette in a window: used on small screens and by the "+" between blocks. */
export const BlockSelectorModal: React.FC<BlockSelectorModalProps> = ({ isOpen, onClose, onAdd, onAddSaved, ...palette }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Adicionar bloco" onClick={(e) => e.stopPropagation()} className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-sm sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">Adicionar bloco aqui</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto">
          <BlockPalette {...palette} onAdd={(type) => { onAdd(type); onClose(); }} onAddSaved={(saved) => { onAddSaved(saved); onClose(); }} />
        </div>
      </div>
    </div>
  );
};
