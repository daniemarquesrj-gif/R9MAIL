import React, { useMemo, useState } from 'react';
import { Monitor, Moon, Smartphone, Sun } from 'lucide-react';
import { applySampleVariables } from '../../utils/sampleData';
import { simulateDarkMode } from '../../utils/darkModeSimulator';

/**
 * Read-only view of an e-mail, sandboxed, with device, dark-mode and sample-data
 * switches. The HTML shown is exactly the one that is exported.
 */
export const EmailFrame: React.FC<{ html: string; initialDevice?: 'desktop' | 'mobile'; title: string; height?: string; width?: number }> = ({ html, initialDevice = 'desktop', title, height = '60vh', width = 700 }) => {
  const [device, setDevice] = useState(initialDevice);
  const [dark, setDark] = useState(false);
  const [sample, setSample] = useState(false);
  const shown = useMemo(() => {
    const filled = sample ? applySampleVariables(html) : html;
    return dark ? simulateDarkMode(filled) : filled;
  }, [html, dark, sample]);

  const toggle = (label: string, icon: React.ReactNode, active: boolean, onClick: () => void) => (
    <button type="button" aria-pressed={active} onClick={onClick} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${active ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>{icon}{label}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="flex rounded-lg bg-slate-200/70 p-0.5">
          {toggle('Computador', <Monitor className="w-3.5 h-3.5" />, device === 'desktop', () => setDevice('desktop'))}
          {toggle('Celular', <Smartphone className="w-3.5 h-3.5" />, device === 'mobile', () => setDevice('mobile'))}
        </div>
        <div className="flex rounded-lg bg-slate-200/70 p-0.5">
          {toggle('Claro', <Sun className="w-3.5 h-3.5" />, !dark, () => setDark(false))}
          {toggle('Escuro', <Moon className="w-3.5 h-3.5" />, dark, () => setDark(true))}
        </div>
        <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} className="accent-indigo-600" /> Preencher {'{{nome}}'} e outras com exemplos</label>
      </div>
      {dark && <p className="mx-auto max-w-2xl text-center text-[11px] text-slate-600">Simulação de como Gmail e Outlook escurecem o e-mail. Imagens não mudam: confira se o logo continua visível.</p>}
      <div className={`mx-auto overflow-hidden rounded-xl border border-slate-300 ${dark ? 'bg-neutral-900' : 'bg-white'}`} style={{ maxWidth: device === 'mobile' ? 375 : width }}>
        <iframe title={title} srcDoc={shown} sandbox="" className="block w-full border-0" style={{ height }} />
      </div>
    </div>
  );
};
