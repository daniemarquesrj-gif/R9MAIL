import React, { useEffect, useMemo } from 'react';
import { FilePlus2, X } from 'lucide-react';
import { STARTER_TEMPLATES, type StarterTemplate } from '../../data/starterTemplates';
import type { BrandKit } from '../../utils/brandKit';
import { TemplateMiniPreview } from '../TemplateMiniPreview';

interface StarterGridProps {
  kit: BrandKit;
  onPick: (starter: StarterTemplate) => void;
  /** Starts with no blocks. */
  onBlank?: () => void;
}

/** Ready-made structures, already in the brand colors. */
export const StarterGrid: React.FC<StarterGridProps> = ({ kit, onPick, onBlank }) => {
  const previews = useMemo(() => STARTER_TEMPLATES.map((starter) => starter.build(kit).blocks), [kit]);
  const card = 'flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left hover:border-indigo-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-indigo-500 cursor-pointer';
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3">
      {onBlank && (
        <button type="button" onClick={onBlank} className={`${card} items-center justify-center gap-2 border-dashed p-6 text-center min-h-40`}>
          <FilePlus2 className="w-7 h-7 text-indigo-600" />
          <span className="text-sm font-bold text-slate-800">Em branco</span>
          <span className="text-xs text-slate-500">Monte do zero, bloco a bloco</span>
        </button>
      )}
      {STARTER_TEMPLATES.map((starter, index) => (
        <button key={starter.id} type="button" onClick={() => onPick(starter)} className={card}>
          <span aria-hidden="true" className="block h-36 w-full overflow-hidden border-b border-slate-100 bg-slate-100 p-2 pointer-events-none">
            <TemplateMiniPreview blocks={previews[index]} variant="card" label={starter.name} />
          </span>
          <span className="block p-3">
            <span className="block text-sm font-bold text-slate-800">{starter.name}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{starter.description}</span>
          </span>
        </button>
      ))}
    </div>
  );
};

export const StarterModal: React.FC<StarterGridProps & { isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose, ...grid }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div role="dialog" aria-modal="true" aria-label="Novo e-mail" className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-800">Novo e-mail</h2>
            <p className="text-xs text-slate-500">O e-mail atual fica guardado nos seus rascunhos, na tela inicial.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto p-6"><StarterGrid {...grid} /></div>
      </div>
    </div>
  );
};
