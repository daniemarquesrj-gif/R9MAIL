import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { clearDraft, listDrafts, type DraftSummary } from '../utils/templateStore';
import { TemplateMiniPreview } from './TemplateMiniPreview';

const when = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

/** The user's private e-mails in progress. Hidden when there are none or they can't be read. */
export const DraftsSection: React.FC<{ onOpen: (documentId: string) => void }> = ({ onOpen }) => {
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);

  useEffect(() => {
    let active = true;
    // The library section below already reports connection problems.
    listDrafts().then((list) => { if (active) setDrafts(list); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const remove = async (draft: DraftSummary) => {
    if (!window.confirm(`Excluir o rascunho "${draft.emailData.subject || 'Sem assunto'}"? Não dá para desfazer.`)) return;
    try {
      await Promise.all(draft.documentIds.map(clearDraft));
      setDrafts((list) => list.filter((item) => item !== draft));
    } catch {
      window.alert('Não foi possível excluir o rascunho. Confira a conexão e tente de novo.');
    }
  };

  if (!drafts.length) return null;
  return (
    <section className="my-8" aria-label="Seus rascunhos">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">Continuar de onde parou</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">Seus rascunhos, visíveis só para esta conta.</p>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {drafts.map((draft) => (
          <li key={draft.documentId} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md">
            <button type="button" onClick={() => onOpen(draft.documentId)} className="flex w-full items-center gap-3 p-3 text-left cursor-pointer">
              <span className="block h-24 w-28 shrink-0 overflow-hidden rounded-lg"><TemplateMiniPreview blocks={draft.blocks} variant="card" /></span>
              <span className="min-w-0 pr-7">
                <span className="line-clamp-2 text-sm font-bold text-slate-900">{draft.emailData.subject || 'Sem assunto'}</span>
                <span className="mt-1 block text-xs text-slate-500">{when(draft.savedAt)} · {draft.blocks.length} {draft.blocks.length === 1 ? 'bloco' : 'blocos'}</span>
              </span>
            </button>
            <button type="button" onClick={() => { void remove(draft); }} aria-label={`Excluir rascunho ${draft.emailData.subject || 'sem assunto'}`} title="Excluir rascunho" className="absolute right-2 top-2 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
};
