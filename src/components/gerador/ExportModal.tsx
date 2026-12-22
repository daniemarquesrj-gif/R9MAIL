import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Check, CheckCircle2, ClipboardCheck, Code2, Copy, Download, Eye, FileText, Mail, X, XCircle,
} from 'lucide-react';
import type { EmailBlock, EmailData } from '../../types';
import { GMAIL_CLIP_BYTES, runEmailChecklist, type ChecklistIssue } from '../../utils/emailChecklist';
import { compileTransportHtml, minifyEmailHtml } from '../../utils/emailCompiler';
import { buildEml } from '../../utils/emlBuilder';
import { compilePlainText } from '../../utils/plainTextCompiler';
import type { ToastKind } from '../ui/Toast';
import { EmailFrame } from './EmailFrame';

interface ExportModalProps {
  onClose: () => void;
  blocks: EmailBlock[];
  emailData: EmailData;
  /** Closes the modal and takes the user to where the issue can be fixed. */
  onFixIssue: (issue: ChecklistIssue) => void;
  onShowToast: (message: string, kind?: ToastKind) => void;
}

type Tab = 'review' | 'preview' | 'code' | 'text';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    const done = document.execCommand('copy');
    textArea.remove();
    return done;
  }
}

function downloadFile(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function fileBaseName(subject: string): string {
  return subject
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'email';
}

export const ExportModal: React.FC<ExportModalProps> = ({ onClose, blocks, emailData, onFixIssue, onShowToast }) => {
  const [lean, setLean] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const subject = emailData.subject || '';

  const { html, text, issues } = useMemo(() => {
    const full = compileTransportHtml(emailData, blocks);
    const compact = minifyEmailHtml(compileTransportHtml(emailData, blocks, { markers: false }));
    const exported = lean ? compact : full;
    return { html: exported, text: compilePlainText(blocks), issues: runEmailChecklist(blocks, emailData, exported) };
  }, [blocks, emailData, lean]);

  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  // Opens on the review when something needs attention, otherwise straight to the result.
  const [tab, setTab] = useState<Tab>(() => (issues.length ? 'review' : 'preview'));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const bytes = new TextEncoder().encode(html).length;
  const share = Math.min(100, Math.round((bytes / GMAIL_CLIP_BYTES) * 100));
  const baseName = fileBaseName(subject);

  const flash = (id: string) => {
    setCopied(id);
    window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 2500);
  };
  const copy = async (id: string, content: string, message: string) => {
    if (await copyText(content)) {
      flash(id);
      onShowToast(message);
    } else onShowToast('O navegador bloqueou a cópia. Selecione o código e use Ctrl+C.', 'error');
  };
  const copyRendered = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      flash('rendered');
      onShowToast('E-mail copiado. Abra uma mensagem nova no Gmail e use Ctrl+V.');
    } catch {
      onShowToast('Este navegador não permite copiar o e-mail montado. Baixe o arquivo .eml ou use o código HTML.', 'error');
    }
  };

  const tabButton = (id: Tab, label: string, icon: React.ReactNode, badge?: React.ReactNode) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
      {icon}{label}{badge}
    </button>
  );
  const secondary = 'flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer';
  const mark = (id: string, icon: React.ReactNode) => (copied === id ? <Check className="w-4 h-4 text-emerald-600" /> : icon);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Exportar e-mail" className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-base font-bold text-slate-800">Exportar e-mail</h2>
            <p className="text-xs text-slate-500">Confira a revisão e leve o HTML para o disparador.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5">
          <div role="tablist" className="flex flex-wrap rounded-lg bg-slate-100 p-0.5">
            {tabButton('review', 'Revisão', <ClipboardCheck className="w-3.5 h-3.5" />, issues.length > 0 && <span className={`rounded-full px-1.5 text-[10px] font-bold text-white ${errors.length ? 'bg-rose-600' : 'bg-amber-600'}`}>{issues.length}</span>)}
            {tabButton('preview', 'Visualizar', <Eye className="w-3.5 h-3.5" />)}
            {tabButton('code', 'Código HTML', <Code2 className="w-3.5 h-3.5" />)}
            {tabButton('text', 'Texto puro', <FileText className="w-3.5 h-3.5" />)}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-600" title="O Gmail corta mensagens com mais de 102 KB de HTML.">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200"><span className={`block h-full ${share >= 100 ? 'bg-rose-600' : share > 80 ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ width: `${share}%` }} /></span>
            {(bytes / 1024).toFixed(1).replace('.', ',')} KB de 102 KB
          </div>
        </div>

        <div className="flex-grow overflow-y-auto bg-slate-50 p-5">
          {tab === 'review' && (
            <div className="space-y-3">
              {issues.length === 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-bold text-emerald-900">Nada a corrigir</p>
                    <p className="mt-0.5 text-xs text-emerald-800">Links, imagens, contraste, variáveis, descadastro e tamanho foram verificados.</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  {errors.length > 0 ? `${errors.length} ${errors.length === 1 ? 'problema chegaria' : 'problemas chegariam'} ao destinatário` : 'Nenhum problema grave'}
                  {warnings.length > 0 && ` e ${warnings.length} ${warnings.length === 1 ? 'sugestão' : 'sugestões'}`}. Clique em um item para corrigir.
                </p>
              )}
              <ul className="space-y-2">
                {issues.map((issue) => {
                  const fixable = Boolean(issue.blockId || issue.target);
                  return (
                    <li key={issue.id}>
                      <button type="button" onClick={() => onFixIssue(issue)} disabled={!fixable} className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left enabled:hover:border-indigo-300 enabled:cursor-pointer">
                        {issue.severity === 'error' ? <XCircle className="mt-0.5 w-4 h-4 shrink-0 text-rose-600" /> : <AlertTriangle className="mt-0.5 w-4 h-4 shrink-0 text-amber-600" />}
                        <span className="min-w-0 flex-grow">
                          <span className="block text-xs font-bold text-slate-800">{issue.title}</span>
                          {issue.detail && <span className="mt-0.5 block break-words text-[11px] text-slate-600">{issue.detail}</span>}
                        </span>
                        {fixable && <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-indigo-600">Corrigir <ArrowRight className="w-3 h-3" /></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {tab === 'preview' && <EmailFrame html={html} title="E-mail exportado" height="50vh" />}
          {tab === 'code' && (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={lean} onChange={(e) => setLean(e.target.checked)} className="mt-0.5 accent-indigo-600" />
                <span><b>HTML enxuto</b>: arquivo menor. Ao importar de volta, alguns ajustes dos blocos podem se perder.</span>
              </label>
              <textarea readOnly aria-label="Código HTML do e-mail" value={html} onFocus={(e) => e.currentTarget.select()} className="block h-[46vh] w-full resize-none rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100 focus:outline-none" />
            </div>
          )}
          {tab === 'text' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="max-w-xl text-xs text-slate-600">O mesmo conteúdo sem formatação. Se o disparador tiver um campo "versão texto", cole aqui: enviar as duas versões ajuda na entrega.</p>
                <button type="button" onClick={() => void copy('text', text, 'Texto puro copiado.')} className={secondary}>{mark('text', <Copy className="w-4 h-4" />)} Copiar texto</button>
              </div>
              <textarea readOnly aria-label="Versão em texto puro" value={text} className="block h-[46vh] w-full resize-none rounded-xl border border-slate-200 bg-white p-4 font-mono text-xs text-slate-800 focus:outline-none" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" onClick={() => void copyRendered()} title="Copia o e-mail montado para colar em uma mensagem nova" className={`${secondary} sm:mr-auto`}>{mark('rendered', <Mail className="w-4 h-4" />)} Copiar para o Gmail</button>
          <button type="button" onClick={() => { downloadFile(buildEml({ subject, html, text }), `${baseName}.eml`, 'message/rfc822'); onShowToast('Arquivo .eml baixado. Abra-o no Outlook ou no Apple Mail.'); }} title="Mensagem pronta para abrir no Outlook ou no Apple Mail" className={secondary}><Download className="w-4 h-4" /> .eml</button>
          <button type="button" onClick={() => { downloadFile(html, `${baseName}.html`, 'text/html;charset=utf-8'); onShowToast('Arquivo .html baixado.'); }} className={secondary}><Download className="w-4 h-4" /> .html</button>
          <button type="button" onClick={() => void copy('html', html, 'Código HTML copiado.')} className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer">{copied === 'html' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied === 'html' ? 'Copiado' : 'Copiar HTML'}</button>
        </div>
      </div>
    </div>
  );
};
