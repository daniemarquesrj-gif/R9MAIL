import React, { useState } from 'react';
import { Copy, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import { blockIcon } from '../../data/blockCatalog';
import { BLOCK_NAMES } from '../../data/blockNames';
import type { EmailBlock } from '../../types';
import { BlockPalette, DRAG_MOVE, type BlockPaletteProps } from './BlockPalette';

interface BlocksSidebarProps extends BlockPaletteProps {
  blocks: EmailBlock[];
  selectedBlockId: string | null;
  onSelect: (id: string) => void;
  /** Moves a block to a position, counted before it is taken out of its place. */
  onMove: (id: string, index: number) => void;
  /** Inserts what was dragged from the palette. */
  onDropPayload: (payload: string, index: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

const strip = (html: unknown): string => String(html ?? '')
  .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** A few words of the content, to tell one "Texto" from another. */
function summary(block: EmailBlock): string {
  if (block.type === 'columns') return (block.columns || []).map((cell) => strip(cell.text) || strip(cell.buttonLabel) || strip(cell.imageAlt)).filter(Boolean).join(' · ');
  return strip(block.headerTitle) || strip(block.text) || strip(block.buttonLabel) || strip(block.imageAlt) || strip(block.couponCode) || strip(block.footerText) || strip(block.html).slice(0, 80);
}

export const BlocksSidebar: React.FC<BlocksSidebarProps> = ({
  blocks, selectedBlockId, onSelect, onMove, onDropPayload, onDuplicate, onDelete, ...palette
}) => {
  const [tab, setTab] = useState<'palette' | 'structure'>('palette');
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const tabButton = (id: typeof tab, label: string) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${tab === id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>{label}</button>
  );

  return (
    <div className="w-full h-full flex flex-col bg-white border-r border-slate-200">
      <div className="p-3 border-b border-slate-200 shrink-0">
        <div role="tablist" className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {tabButton('palette', 'Adicionar')}
          {tabButton('structure', `Estrutura (${blocks.length})`)}
        </div>
      </div>

      <div className="flex-grow overflow-y-auto min-h-0">
        {tab === 'palette' ? (
          <>
            <p className="px-3.5 pt-3 text-[11px] text-slate-500">Arraste para o e-mail ou clique para inserir depois do bloco selecionado.</p>
            <BlockPalette {...palette} />
          </>
        ) : blocks.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">O e-mail ainda não tem blocos.</p>
        ) : (
          <ol
            className="p-3"
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropIndex(null); }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const payload = e.dataTransfer.getData('text/plain');
              if (dropIndex !== null) {
                if (payload.startsWith(DRAG_MOVE)) onMove(payload.slice(DRAG_MOVE.length), dropIndex);
                else onDropPayload(payload, dropIndex);
              }
              setDropIndex(null);
            }}
          >
            {blocks.map((block, index) => {
              const Icon = blockIcon(block.type);
              const selected = block.id === selectedBlockId;
              return (
                <li
                  key={block.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `${DRAG_MOVE}${block.id}`);
                  }}
                  onDragEnd={() => setDropIndex(null)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setDropIndex(e.clientY < rect.top + rect.height / 2 ? index : index + 1);
                  }}
                  className="group relative py-0.5"
                >
                  {dropIndex === index && <span className="absolute inset-x-0 -top-px h-0.5 rounded bg-indigo-600" />}
                  {dropIndex === index + 1 && index === blocks.length - 1 && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded bg-indigo-600" />}
                  <div className={`flex items-center gap-1.5 rounded-lg border p-1.5 ${selected ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                    <GripVertical className="w-3.5 h-3.5 shrink-0 text-slate-400 cursor-grab" aria-hidden="true" />
                    <button type="button" onClick={() => onSelect(block.id)} aria-pressed={selected} className="flex min-w-0 flex-grow items-center gap-2 text-left cursor-pointer">
                      <Icon className="w-4 h-4 shrink-0 text-indigo-600" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-slate-800">{BLOCK_NAMES[block.type]}</span>
                        {summary(block) && <span className="block truncate text-[11px] text-slate-500">{summary(block)}</span>}
                      </span>
                    </button>
                    {block.hideOnMobile && <EyeOff className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-label="Escondido no celular" />}
                    <span className="hidden shrink-0 group-hover:flex group-focus-within:flex">
                      <button type="button" onClick={() => onDuplicate(block.id)} title="Duplicar" aria-label="Duplicar bloco" className="p-1 rounded text-slate-500 hover:text-indigo-600 cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => onDelete(block.id)} title="Excluir" aria-label="Excluir bloco" className="p-1 rounded text-slate-500 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};
