import React, { useEffect, useId, useRef, useState } from 'react';
import { Bold, Eraser, Italic, Link2, Link2Off, List, ListOrdered, Strikethrough, Underline, UserRound } from 'lucide-react';
import { normalizeLinkValue } from '../../../data/blockProperties';
import { EMAIL_VARIABLES } from '../../../utils/sampleData';
import { escapeHtml } from '../../../utils/security';
import { RichTextEditor, type RichTextEditorRef } from '../../RichTextEditor';
import { inputClass } from './fields';

interface RichFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeight?: string;
  /** `label`: text of a button, which can't contain links, lists or line breaks. */
  variant?: 'text' | 'heading' | 'label';
  hint?: React.ReactNode;
}

const TOOL = 'w-7 h-7 rounded-md flex items-center justify-center text-slate-600 hover:bg-white hover:text-indigo-700 cursor-pointer';

/** Formatted text with its own toolbar: everything there acts on the selected words. */
export const RichField: React.FC<RichFieldProps> = ({ label, value, onChange, placeholder, minHeight = '64px', variant = 'text', hint }) => {
  const editorRef = useRef<RichTextEditorRef | null>(null);
  const labelId = useId();
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [variablesOpen, setVariablesOpen] = useState(false);
  const canLink = variant !== 'label';

  useEffect(() => { if (!canLink) setLinkOpen(false); }, [canLink]);

  const run = (command: string) => editorRef.current?.execCommand(command);
  const openLink = () => {
    const current = editorRef.current?.currentLink();
    setLinkText(current?.text || editorRef.current?.getSelectionText().trim() || '');
    setLinkUrl(current?.href || '');
    setLinkError('');
    setLinkOpen(true);
  };
  const applyLink = () => {
    const href = normalizeLinkValue(linkUrl);
    if (!href) {
      setLinkError('Informe um endereço válido, como www.seusite.com.br');
      return;
    }
    editorRef.current?.applyLink(href, escapeHtml(linkText.trim() || href.replace(/^mailto:|^https?:\/\//, '')));
    setLinkOpen(false);
  };

  const tool = (title: string, icon: React.ReactNode, onClick: () => void, pressed?: boolean) => (
    // onMouseDown keeps the text selection while the button is clicked.
    <button type="button" title={title} aria-label={title} aria-pressed={pressed} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={`${TOOL} ${pressed ? 'bg-white text-indigo-700' : ''}`}>{icon}</button>
  );

  return (
    <div className="space-y-1.5">
      <span id={labelId} className="block font-semibold text-slate-700">{label}</span>
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 p-1">
          {tool('Negrito', <Bold className="w-3.5 h-3.5" />, () => run('bold'))}
          {tool('Itálico', <Italic className="w-3.5 h-3.5" />, () => run('italic'))}
          {canLink && tool('Sublinhado', <Underline className="w-3.5 h-3.5" />, () => run('underline'))}
          {canLink && tool('Tachado', <Strikethrough className="w-3.5 h-3.5" />, () => run('strikeThrough'))}
          {canLink && (
            <label title="Cor das palavras selecionadas" className={`${TOOL} relative`} onMouseDown={() => editorRef.current?.saveSelection()}>
              <span className="font-bold text-[13px] leading-none border-b-[3px] border-rose-500">A</span>
              <input type="color" aria-label="Cor das palavras selecionadas" defaultValue="#e11d48" onChange={(e) => editorRef.current?.applyInlineStyle('color', e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
            </label>
          )}
          {variant === 'text' && tool('Lista', <List className="w-3.5 h-3.5" />, () => run('insertUnorderedList'))}
          {variant === 'text' && tool('Lista numerada', <ListOrdered className="w-3.5 h-3.5" />, () => run('insertOrderedList'))}
          {canLink && tool('Inserir ou editar link', <Link2 className="w-3.5 h-3.5" />, openLink, linkOpen)}
          {tool('Limpar formatação', <Eraser className="w-3.5 h-3.5" />, () => run('removeFormat'))}
          {tool('Inserir dado do contato', <UserRound className="w-3.5 h-3.5" />, () => setVariablesOpen((open) => !open), variablesOpen)}
        </div>
        {variablesOpen && (
          <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-indigo-50/50 p-1.5">
            {EMAIL_VARIABLES.map((variable) => (
              <button key={variable.key} type="button" title={variable.description} onMouseDown={(e) => e.preventDefault()} onClick={() => { editorRef.current?.insertText(variable.tag); setVariablesOpen(false); }} className="px-2 py-1 rounded-md bg-white border border-indigo-200 hover:bg-indigo-100 text-[11px] text-indigo-700 cursor-pointer">
                {variable.label} <span className="font-mono text-[10px] opacity-70">{variable.tag}</span>
              </button>
            ))}
          </div>
        )}
        {linkOpen && (
          <form className="space-y-2 border-b border-slate-200 bg-indigo-50/50 p-2.5" onSubmit={(e) => { e.preventDefault(); applyLink(); }}>
            <input autoFocus aria-label="Endereço do link" value={linkUrl} onChange={(e) => { setLinkUrl(e.target.value); setLinkError(''); }} placeholder="www.seusite.com.br ou {{var1}}" className={`${inputClass} font-mono`} />
            <input aria-label="Texto do link" value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Texto que aparece" className={inputClass} />
            {linkError && <p className="text-[11px] text-rose-600">{linkError}</p>}
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => { editorRef.current?.removeLink(); setLinkOpen(false); }} className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"><Link2Off className="w-3 h-3" /> Remover link</button>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setLinkOpen(false)} className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-white cursor-pointer">Cancelar</button>
                <button type="submit" className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-[11px] font-bold text-white cursor-pointer">Aplicar</button>
              </div>
            </div>
          </form>
        )}
        <RichTextEditor
          ref={editorRef}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          minHeight={minHeight}
          singleLine={variant === 'label'}
          ariaLabelledby={labelId}
          className="r9-rich"
        />
      </div>
      {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
};
