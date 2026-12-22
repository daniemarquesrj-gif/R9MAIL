import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload, Wand2 } from 'lucide-react';
import { UrlField } from './fields';

/** Optimizes and hosts an image, returning its address, or null when it failed (the user is told why). */
export type ImageUploader = (source: File | string) => Promise<string | null>;

export const ImageField: React.FC<{
  value: string;
  onChange: (url: string) => void;
  onUpload: ImageUploader;
  compact?: boolean;
}> = ({ value, onChange, onUpload, compact }) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const send = async (source: File | string) => {
    setBusy(true);
    try {
      const url = await onUpload(source);
      if (url) onChange(url);
    } finally {
      setBusy(false);
    }
  };
  const drop = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDragging(true); },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void send(file);
    },
  };
  const small = 'px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-60';

  return (
    <div className="space-y-2" {...drop}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="Escolher arquivo de imagem"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void send(file);
        }}
      />
      {value ? (
        <>
          <div className={`rounded-lg border bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:16px_16px] p-2 ${dragging ? 'border-indigo-500' : 'border-slate-200'}`}>
            <img src={value} alt="" className={`${compact ? 'max-h-20' : 'max-h-36'} mx-auto object-contain`} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={small}>
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} {busy ? 'Enviando…' : 'Trocar'}
            </button>
            {!compact && (
              <button type="button" disabled={busy} onClick={() => void send(value)} className={small} title="Reduz o peso da imagem e hospeda uma cópia nossa">
                <Wand2 className="w-3.5 h-3.5" /> Otimizar
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => onChange('')} className={`${small} hover:text-rose-600`}><Trash2 className="w-3.5 h-3.5" /> Remover</button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className={`w-full rounded-lg border-2 border-dashed ${compact ? 'py-3' : 'py-6'} px-3 text-center cursor-pointer ${dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 bg-slate-50/60'}`}
        >
          {busy ? <Loader2 className="w-5 h-5 mx-auto animate-spin text-indigo-600" /> : <ImagePlus className="w-5 h-5 mx-auto text-slate-400" />}
          <span className="block mt-1.5 font-semibold text-slate-700">{busy ? 'Enviando imagem…' : 'Escolher ou arrastar imagem'}</span>
          {!compact && <span className="block mt-0.5 text-[11px] text-slate-500">PNG, JPG, WEBP ou GIF de até 15 MB</span>}
        </button>
      )}
      {!compact && <UrlField label="Endereço da imagem" value={value} onChange={onChange} placeholder="https://…/imagem.png" />}
    </div>
  );
};
