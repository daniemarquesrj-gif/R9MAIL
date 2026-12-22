import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Blocks, FileUp, Image as ImageIcon, Lock, X } from 'lucide-react';
import type { EmailBlock, EmailData } from '../../types';
import { compileBlocksForEmail } from '../../utils/emailCompiler';
import { analyzeHtmlConversion, type HtmlImportAnalysis } from '../../utils/htmlImportAnalysis';
import { extractEmailMeta, htmlToRawBlock } from '../../utils/htmlParser';
import { sanitizeEmailHtml } from '../../utils/security';

export interface ImportedEmail {
  blocks: EmailBlock[];
  /** Colors, width, subject and inbox preview found in the original. */
  data: Partial<EmailData>;
}

interface ImportModalProps {
  onClose: () => void;
  onImport: (result: ImportedEmail) => void;
  /** Whether there is something in the editor that will be replaced. */
  replacesContent: boolean;
}

interface Loaded {
  original: string;
  analysis: HtmlImportAnalysis;
  raw: EmailBlock | null;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Many older files are not UTF-8, which used to turn accents into garbage. */
async function readHtmlFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export const ImportModal: React.FC<ImportModalProps> = ({ onClose, onImport, replacesContent }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [mode, setMode] = useState<'blocks' | 'original'>('blocks');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const analyze = (html: string) => {
    setError('');
    if (!/<[a-z][\s\S]*>/i.test(html)) {
      setError('Isto não parece ser HTML. Cole o código-fonte do e-mail, que começa com algo como <html> ou <table>.');
      return;
    }
    try {
      const analysis = analyzeHtmlConversion(html);
      const raw = htmlToRawBlock(html);
      if (!analysis.blocks.length && !raw) {
        setError('Não encontramos conteúdo de e-mail neste HTML.');
        return;
      }
      // Blocks are the default; when much would be lost, start from the faithful option.
      const poor = !analysis.blocks.length || (analysis.textCoveragePercent !== null && analysis.textCoveragePercent < 80);
      setMode(poor && raw ? 'original' : 'blocks');
      setLoaded({ original: sanitizeEmailHtml(html), analysis, raw });
    } catch {
      setError('Não foi possível ler este HTML. Confira se o código está completo.');
    }
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') {
      setError('Escolha um arquivo .html ou .htm.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('O arquivo passa de 5 MB. Se as imagens estão embutidas no código, exporte-as separadas.');
      return;
    }
    const html = await readHtmlFile(file);
    setCode(html);
    analyze(html);
  };

  const result = useMemo<ImportedEmail | null>(() => {
    if (!loaded) return null;
    const { analysis, raw, original } = loaded;
    const blocks = mode === 'original' && raw ? [raw] : analysis.blocks;
    return { blocks, data: { ...analysis.settings, ...extractEmailMeta(original) } };
  }, [loaded, mode]);
  const converted = useMemo(() => (result ? compileBlocksForEmail(result.blocks, result.data) : ''), [result]);

  const modeButton = (id: typeof mode, title: string, detail: string, icon: React.ReactNode, disabled = false) => (
    <button type="button" role="radio" aria-checked={mode === id} disabled={disabled} onClick={() => setMode(id)} className={`flex items-start gap-3 rounded-xl border p-3 text-left disabled:opacity-50 enabled:cursor-pointer ${mode === id ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-white enabled:hover:border-indigo-300'}`}>
      <span className="mt-0.5 text-indigo-600">{icon}</span>
      <span><span className="block text-xs font-bold text-slate-800">{title}</span><span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600">{detail}</span></span>
    </button>
  );

  const missing = loaded?.analysis.missingWords || [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Importar HTML" className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${loaded ? 'max-w-6xl' : 'max-w-2xl'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-base font-bold text-slate-800">Importar HTML</h2>
            <p className="text-xs text-slate-500">{loaded ? 'Compare antes de confirmar.' : 'Traga um e-mail feito em outra ferramenta ou exportado daqui.'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        {!loaded || !result ? (
          <div className="space-y-4 overflow-y-auto p-5">
            <input ref={inputRef} type="file" accept=".html,.htm,text/html" aria-label="Escolher arquivo HTML" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void openFile(file); }} />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); void openFile(e.dataTransfer.files?.[0]); }}
              className={`w-full rounded-xl border-2 border-dashed px-4 py-8 text-center cursor-pointer ${dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-400'}`}
            >
              <FileUp className="mx-auto w-7 h-7 text-indigo-600" />
              <span className="mt-2 block text-sm font-bold text-slate-800">Escolher ou arrastar um arquivo .html</span>
            </button>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Ou cole o código HTML</span>
              <textarea value={code} onChange={(e) => { setCode(e.target.value); setError(''); }} placeholder="<html>…</html>" spellCheck={false} className="block h-44 w-full resize-y rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none" />
            </label>
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            <div className="flex justify-end">
              <button type="button" disabled={!code.trim()} onClick={() => analyze(code)} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 enabled:cursor-pointer">Continuar</button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4 overflow-y-auto p-5">
              <div role="radiogroup" aria-label="Como importar" className="grid gap-3 sm:grid-cols-2">
                {modeButton('blocks', 'Converter em blocos editáveis', `${loaded.analysis.blockCount} blocos. Tudo fica editável; o visual pode mudar um pouco.`, <Blocks className="w-5 h-5" />, !loaded.analysis.blocks.length)}
                {modeButton('original', 'Manter o design original', 'Fica idêntico, em um bloco de HTML. Para mudar textos, edita-se o código ou converte-se depois.', <Lock className="w-5 h-5" />, !loaded.raw)}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {([['Original', loaded.original], ['Resultado', converted]] as const).map(([label, html]) => (
                  <figure key={label} className="min-w-0">
                    <figcaption className="mb-1.5 text-xs font-bold text-slate-700">{label}</figcaption>
                    <iframe title={label} srcDoc={html} sandbox="" className="block h-[46vh] w-full rounded-xl border border-slate-300 bg-white" />
                  </figure>
                ))}
              </div>
              {mode === 'blocks' && (
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" /> Aproveitado:</span>
                    <span><b className="text-slate-800">{loaded.analysis.textCoveragePercent ?? 100}%</b> do texto</span>
                    <span><b className="text-slate-800">{loaded.analysis.retainedImageCount}/{loaded.analysis.sourceImageCount}</b> imagens</span>
                    <span><b className="text-slate-800">{loaded.analysis.retainedLinkCount}/{loaded.analysis.sourceLinkCount}</b> links</span>
                  </p>
                  {missing.length > 0 && <p className="text-amber-800">Palavras que ficaram de fora: {missing.slice(0, 25).join(', ')}{missing.length > 25 ? '…' : ''}</p>}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setLoaded(null)} className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"><ArrowLeft className="w-4 h-4" /> Trocar arquivo</button>
              <div className="flex items-center gap-3">
                {replacesContent && <span className="text-[11px] text-slate-500">Substitui o conteúdo atual. Dá para desfazer com Ctrl+Z.</span>}
                <button type="button" onClick={() => onImport(result)} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer">Importar</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
