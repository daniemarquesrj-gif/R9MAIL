import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ColumnCell, ColumnRatio, EmailBlock } from '../../types';
import { MAX_COLUMNS, MIN_COLUMNS } from '../../utils/blockNormalizer';
import { ImageField, type ImageUploader } from './properties/ImageField';
import { RichField } from './properties/RichField';
import { NumberField, Segmented, TextField, UrlField } from './properties/fields';

interface ColumnsEditorProps {
  block: EmailBlock;
  onChange: (props: Partial<EmailBlock>, field?: string) => void;
  onUploadImage: ImageUploader;
}

const COUNTS = Array.from({ length: MAX_COLUMNS - MIN_COLUMNS + 1 }, (_, i) => String(MIN_COLUMNS + i));

export const ColumnsEditor: React.FC<ColumnsEditorProps> = ({ block, onChange, onUploadImage }) => {
  const columns: ColumnCell[] = block.columns?.length ? block.columns : [{}, {}];

  const updateCell = (index: number, patch: Partial<ColumnCell>) =>
    onChange({ columns: columns.map((cell, i) => (i === index ? { ...cell, ...patch } : cell)) }, `columns.${index}.${Object.keys(patch).join()}`);

  const setCount = (count: number) => {
    const removed = columns.slice(count).some((cell) => cell.imageUrl || cell.text || cell.buttonLabel);
    if (removed && !window.confirm('As últimas colunas têm conteúdo e serão removidas. Continuar?')) return;
    const next = columns.slice(0, count);
    while (next.length < count) next.push({ text: `<b>Item ${next.length + 1}</b><br/>Descrição curta.` });
    onChange({ columns: next, columnRatio: count === 2 ? block.columnRatio : undefined });
  };

  const swap = (index: number, to: number) => {
    const next = [...columns];
    [next[index], next[to]] = [next[to], next[index]];
    onChange({ columns: next });
  };

  return (
    <div className="space-y-4">
      <Segmented
        label="Quantidade"
        value={String(columns.length)}
        options={COUNTS.map((count) => ({ value: count, label: count }))}
        onChange={(count) => setCount(Number(count))}
        hint="No celular, uma coluna fica embaixo da outra."
      />
      {columns.length === 2 && (
        <Segmented<ColumnRatio>
          label="Proporção"
          value={block.columnRatio || 'equal'}
          options={[{ value: 'equal', label: 'Iguais' }, { value: '1-2', label: '1/3 + 2/3' }, { value: '2-1', label: '2/3 + 1/3' }]}
          onChange={(columnRatio) => onChange({ columnRatio })}
        />
      )}

      {columns.map((cell, index) => (
        <fieldset key={index} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-3">
          <div className="flex items-center justify-between">
            <legend className="font-bold text-slate-800">Coluna {index + 1}</legend>
            <div className="flex gap-0.5">
              <button type="button" disabled={index === 0} onClick={() => swap(index, index - 1)} aria-label={`Mover coluna ${index + 1} para a esquerda`} title="Mover para a esquerda" className="p-1 rounded text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"><ArrowLeft className="w-3.5 h-3.5" /></button>
              <button type="button" disabled={index === columns.length - 1} onClick={() => swap(index, index + 1)} aria-label={`Mover coluna ${index + 1} para a direita`} title="Mover para a direita" className="p-1 rounded text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"><ArrowRight className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          <ImageField compact value={cell.imageUrl || ''} onChange={(imageUrl) => updateCell(index, { imageUrl })} onUpload={onUploadImage} />
          {cell.imageUrl && (
            <>
              <TextField label="Descrição da imagem" value={cell.imageAlt || ''} onChange={(imageAlt) => updateCell(index, { imageAlt })} placeholder="O que aparece na imagem" />
              <UrlField label="Link da imagem (opcional)" value={cell.imageLink || ''} onChange={(imageLink) => updateCell(index, { imageLink })} />
              <NumberField label="Largura da imagem" min={16} max={360} value={cell.imageWidthPx ?? 360} onChange={(width) => updateCell(index, { imageWidthPx: width >= 360 ? undefined : width })} hint="No máximo, ocupa a coluna inteira." />
            </>
          )}
          <RichField label="Texto" value={cell.text || ''} onChange={(text) => updateCell(index, { text })} placeholder="Texto da coluna" />
          <RichField variant="label" minHeight="36px" label="Botão" value={cell.buttonLabel || ''} onChange={(buttonLabel) => updateCell(index, { buttonLabel })} placeholder="Vazio = sem botão" />
          {cell.buttonLabel && <UrlField label="Link do botão" required variables value={cell.buttonUrl || ''} onChange={(buttonUrl) => updateCell(index, { buttonUrl })} />}
        </fieldset>
      ))}
    </div>
  );
};
