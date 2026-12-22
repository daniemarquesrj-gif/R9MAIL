import React, { useEffect, useId, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, ExternalLink, RotateCcw } from 'lucide-react';
import { normalizeLinkValue } from '../../../data/blockProperties';

/* Small form controls shared by every properties panel. */

export const FONT_FAMILIES = [
  { label: 'Helvetica / Arial', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Georgia (serifa)', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: "'Times New Roman', Times, serif" },
  { label: 'Trebuchet MS', value: "'Trebuchet MS', sans-serif" },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Courier New (mono)', value: "'Courier New', Courier, monospace" },
];

export const COLOR_PRESETS = ['#003bb3', '#4f46e5', '#0284c7', '#059669', '#d97706', '#e11d48', '#1e293b', '#64748b', '#f1f5f9', '#ffffff'];

export const inputClass = 'w-full p-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500';

export const Section: React.FC<{ title: string; defaultOpen?: boolean; children: React.ReactNode }> = ({ title, defaultOpen = true, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-slate-100">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
      >
        {title}
        {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
      </button>
      {open && <div className="px-4 pb-5 pt-1 space-y-4 text-xs">{children}</div>}
    </section>
  );
};

export const Field: React.FC<{ label: string; hint?: React.ReactNode; aside?: React.ReactNode; htmlFor?: string; children: React.ReactNode }> = ({ label, hint, aside, htmlFor, children }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="font-semibold text-slate-700">{label}</label>
      {aside}
    </div>
    {children}
    {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
  </div>
);

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: React.ReactNode;
  maxLength?: number;
  className?: string;
  multiline?: number;
}

export const TextField: React.FC<TextFieldProps> = ({ label, value, onChange, placeholder, hint, maxLength, className = '', multiline }) => {
  const id = useId();
  const common = { id, value, placeholder, maxLength, className: `${inputClass} ${className}` };
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      {multiline
        ? <textarea {...common} rows={multiline} onChange={(e) => onChange(e.target.value)} />
        : <input type="text" {...common} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
};

/**
 * Address of a link. It is stored while typing as soon as it is usable (completed with
 * https:// when needed), and an address that can't be used is explained instead of
 * silently disappearing.
 */
export const UrlField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: React.ReactNode;
  required?: boolean;
  /** Quick values, such as {{var1}}. */
  variables?: boolean;
}> = ({ label, value, onChange, placeholder = 'www.seusite.com.br', hint, required, variables }) => {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(value); }, [value, focused]);

  const normalized = normalizeLinkValue(draft);
  const invalid = normalized === null;
  const change = (next: string) => {
    setDraft(next);
    const ready = normalizeLinkValue(next);
    if (ready !== null && ready !== value) onChange(ready);
  };

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      aside={value && /^https?:/.test(value) && !invalid ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline">
          Testar <ExternalLink className="w-3 h-3" />
        </a>
      ) : undefined}
    >
      <input
        id={id}
        type="text"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        aria-invalid={invalid || (required && !value)}
        className={`${inputClass} font-mono ${invalid ? 'border-rose-400' : required && !draft.trim() ? 'border-amber-400' : ''}`}
      />
      {variables && (
        <div className="flex flex-wrap gap-1">
          {['{{var1}}', '{{var2}}', '{{var3}}'].map((tag) => (
            <button key={tag} type="button" onClick={() => change(tag)} title="Usar um link diferente para cada contato" className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-[10px] font-mono text-slate-600 hover:text-indigo-700 cursor-pointer">{tag}</button>
          ))}
        </div>
      )}
      {invalid && <p className="flex items-center gap-1 text-[11px] text-rose-600"><AlertCircle className="w-3 h-3 shrink-0" /> Endereço inválido. Exemplo: https://www.seusite.com.br</p>}
      {!invalid && required && !draft.trim() && <p className="flex items-center gap-1 text-[11px] text-amber-700"><AlertCircle className="w-3 h-3 shrink-0" /> Sem link, o clique não leva a lugar nenhum.</p>}
    </Field>
  );
};

export const ColorField: React.FC<{
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (value: string | undefined) => void;
  /** Shows a button to go back to the default (no color of its own). */
  clearable?: boolean;
  hint?: React.ReactNode;
}> = ({ label, value, fallback, onChange, clearable, hint }) => {
  const id = useId();
  const shown = value || fallback;
  const [draft, setDraft] = useState(shown);
  const [open, setOpen] = useState(false);
  useEffect(() => setDraft(shown), [shown]);
  const commit = (next: string) => {
    setDraft(next);
    const hex = next.trim().startsWith('#') ? next.trim() : `#${next.trim()}`;
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) onChange(hex.toLowerCase());
  };
  const picker = /^#[0-9a-f]{6}$/i.test(shown) ? shown : /^#[0-9a-f]{3}$/i.test(shown) ? shown.replace(/[0-9a-f]/gi, '$&$&') : fallback;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-semibold text-slate-700 min-w-0">{label}</label>
        <div className="flex items-center gap-1.5 shrink-0">
          {clearable && value && (
            <button type="button" onClick={() => onChange(undefined)} title="Voltar ao padrão" aria-label={`${label}: voltar ao padrão`} className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><RotateCcw className="w-3 h-3" /></button>
          )}
          <input type="color" aria-label={`${label}: escolher`} value={picker} onChange={(e) => onChange(e.target.value)} onFocus={() => setOpen(true)} className="w-7 h-7 rounded-md cursor-pointer border border-slate-300 p-0.5 bg-white" />
          <input id={id} type="text" value={clearable && !value && draft === fallback ? '' : draft} placeholder={clearable ? 'padrão' : fallback} maxLength={7} spellCheck={false} onFocus={() => setOpen(true)} onChange={(e) => commit(e.target.value)} onBlur={() => setDraft(shown)} className="w-[72px] p-1.5 rounded-md border border-slate-300 font-mono text-[11px] uppercase" />
        </div>
      </div>
      {open && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {COLOR_PRESETS.map((color) => (
            <button key={color} type="button" onClick={() => onChange(color)} title={color} aria-label={`${label} ${color}`} className={`w-5 h-5 rounded-md border cursor-pointer hover:scale-110 transition-transform ${shown.toLowerCase() === color ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-slate-300'}`} style={{ backgroundColor: color }} />
          ))}
        </div>
      )}
      {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
};

/** Slider plus exact value. The typed number is only applied when it is within the limits. */
export const NumberField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  unit?: string;
  hint?: React.ReactNode;
}> = ({ label, value, min, max, onChange, unit = 'px', hint }) => {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const type = (next: string) => {
    setDraft(next);
    const number = Number(next);
    if (next.trim() && Number.isFinite(number) && number >= min && number <= max) onChange(number);
  };
  const commit = () => {
    const number = Number(draft);
    if (draft.trim() && Number.isFinite(number)) onChange(Math.max(min, Math.min(max, Math.round(number))));
    setDraft(String(value));
  };
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="flex items-center gap-3">
        <input type="range" aria-label={label} min={min} max={max} value={Math.max(min, Math.min(max, value))} onChange={(e) => onChange(Number(e.target.value))} className="flex-grow min-w-0 accent-indigo-600 cursor-pointer" />
        <div className="flex items-center gap-1 shrink-0">
          <input id={id} type="number" min={min} max={max} value={draft} onChange={(e) => type(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} className="w-14 p-1 rounded-md border border-slate-300 text-center font-mono text-xs" />
          <span className="text-[10px] text-slate-400">{unit}</span>
        </div>
      </div>
    </Field>
  );
};

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export function Segmented<T extends string>({ label, value, options, onChange, hint }: {
  label: string;
  value: T;
  options: Array<SegmentOption<T>>;
  onChange: (value: T) => void;
  hint?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5" role="group" aria-label={label}>
      <span className="block font-semibold text-slate-700">{label}</span>
      <div className="grid gap-1 bg-slate-100 p-1 rounded-lg" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            aria-label={option.label}
            title={option.label}
            className={`min-h-7 px-1 py-1 rounded-md flex items-center justify-center text-[11px] font-semibold cursor-pointer ${value === option.value ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {option.icon || option.label}
          </button>
        ))}
      </div>
      {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

export const Toggle: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void; hint?: React.ReactNode }> = ({ label, checked, onChange, hint }) => (
  <label className="flex items-start gap-2.5 cursor-pointer">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer" />
    <span>
      <span className="block font-semibold text-slate-700">{label}</span>
      {hint && <span className="block text-[11px] leading-relaxed text-slate-500">{hint}</span>}
    </span>
  </label>
);
