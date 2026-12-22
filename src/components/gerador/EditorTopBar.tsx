import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, ChevronDown, Download, FilePlus2, FileUp, FolderOpen, Menu, Monitor, Paintbrush, Redo2, Save, Smartphone, Undo2,
} from 'lucide-react';
import { SignOutButton } from '../auth/SignOutButton';

interface EditorTopBarProps {
  subject: string;
  onSubjectChange: (subject: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  device: 'desktop' | 'mobile';
  onDeviceChange: (device: 'desktop' | 'mobile') => void;
  saveStatus: 'saved' | 'saving' | 'dirty' | 'error';
  lastSavedTime: string;
  onNavigateHome: () => void;
  onNew: () => void;
  onImport: () => void;
  onExport: () => void;
  onSaveTemplate: () => void;
  onOpenLibrary: () => void;
  onOpenBrandKit: () => void;
  onSignOut: () => Promise<void>;
}

const STATUS = {
  saved: { dot: 'bg-emerald-500', text: 'Rascunho salvo' },
  saving: { dot: 'bg-amber-500 animate-pulse', text: 'Salvando…' },
  dirty: { dot: 'bg-slate-400', text: 'Alterações não salvas' },
  error: { dot: 'bg-red-500', text: 'Falha ao salvar' },
};

export const EditorTopBar: React.FC<EditorTopBarProps> = (props) => {
  const { saveStatus, device } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const status = STATUS[saveStatus];

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const menuItem = (label: string, detail: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onClick(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer">
      {icon}
      <span><span className="block text-xs font-bold">{label}</span><span className="block text-[11px] text-slate-500">{detail}</span></span>
    </button>
  );
  const iconButton = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default">{icon}</button>
  );
  const deviceButton = (id: 'desktop' | 'mobile', label: string, icon: React.ReactNode) => (
    <button type="button" aria-label={label} title={label} aria-pressed={device === id} onClick={() => props.onDeviceChange(id)} className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${device === id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
      {icon}<span className="hidden xl:inline">{label}</span>
    </button>
  );

  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-2 md:px-4 flex items-center justify-between gap-2 z-30">
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <button type="button" onClick={props.onNavigateHome} title="Voltar ao início" aria-label="Voltar ao início" className="p-1.5 shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"><ArrowLeft className="w-4 h-4" /></button>
        <div className="hidden sm:block min-w-0 flex-1 max-w-sm">
          <input
            aria-label="Assunto do e-mail"
            value={props.subject}
            onChange={(e) => props.onSubjectChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}
            maxLength={200}
            placeholder="Escreva o assunto do e-mail"
            className="block w-full truncate rounded-md border border-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-800 hover:border-slate-200 focus:border-indigo-400 focus:outline-none"
          />
          <p role="status" className={`flex items-center gap-1.5 px-1.5 text-[11px] ${saveStatus === 'error' ? 'text-red-600' : 'text-slate-500'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} /> {status.text}{saveStatus === 'saved' && props.lastSavedTime ? ` ${props.lastSavedTime}` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
          {iconButton('Desfazer (Ctrl+Z)', <Undo2 className="w-4 h-4" />, props.onUndo, !props.canUndo)}
          {iconButton('Refazer (Ctrl+Y)', <Redo2 className="w-4 h-4" />, props.onRedo, !props.canRedo)}
        </div>
        <div className="flex items-center rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Tamanho da tela">
          {deviceButton('desktop', 'Computador', <Monitor className="w-4 h-4" />)}
          {deviceButton('mobile', 'Celular', <Smartphone className="w-4 h-4" />)}
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 flex-1">
        <div className="relative">
          <button type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Menu className="w-4 h-4 md:hidden" /><span className="hidden md:inline">Arquivo</span><ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="Fechar menu" tabIndex={-1} onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 cursor-default" />
              <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                {menuItem('Novo e-mail', 'Em branco ou a partir de um modelo', <FilePlus2 className="w-4 h-4" />, props.onNew)}
                {menuItem('Importar HTML', 'Trazer um e-mail pronto', <FileUp className="w-4 h-4" />, props.onImport)}
                <div className="my-1 border-t border-slate-100" />
                {menuItem('Abrir biblioteca', 'Modelos da equipe', <FolderOpen className="w-4 h-4" />, props.onOpenLibrary)}
                {menuItem('Salvar template', 'Publicar na biblioteca (Ctrl+S)', <Save className="w-4 h-4" />, props.onSaveTemplate)}
                <div className="my-1 border-t border-slate-100" />
                {menuItem('Kit da marca', 'Cores, fonte, logo e redes', <Paintbrush className="w-4 h-4" />, props.onOpenBrandKit)}
              </div>
            </>
          )}
        </div>
        <button type="button" onClick={props.onImport} className="hidden lg:flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"><FileUp className="w-4 h-4" /> Importar</button>
        <button type="button" onClick={props.onExport} className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"><Download className="w-4 h-4" /> Exportar</button>
        <SignOutButton
          onSignOut={props.onSignOut}
          compactOnMobile
          className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-wait disabled:opacity-60 sm:flex"
        />
      </div>
    </header>
  );
};
