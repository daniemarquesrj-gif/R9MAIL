import React from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { BLOCK_CATALOG, BLOCK_CATEGORIES } from '../../data/blockCatalog';
import { BLOCK_NAMES } from '../../data/blockNames';
import type { BlockType } from '../../types';
import type { SavedBlock } from '../../utils/personalLibraryStore';

/** Drag payloads understood by the canvas and the structure list. */
export const DRAG_NEW = 'block:';
export const DRAG_SAVED = 'saved:';
export const DRAG_MOVE = 'move:';

export interface BlockPaletteProps {
  onAdd: (type: BlockType) => void;
  savedBlocks: SavedBlock[];
  savedBlocksError: string | null;
  onAddSaved: (saved: SavedBlock) => void;
  onDeleteSaved: (saved: SavedBlock) => void;
}

const startDrag = (payload: string) => (event: React.DragEvent) => {
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData('text/plain', payload);
};

/** Blocks to click or drag into the e-mail. */
export const BlockPalette: React.FC<BlockPaletteProps> = ({ onAdd, savedBlocks, savedBlocksError, onAddSaved, onDeleteSaved }) => (
  <div className="space-y-5 p-3">
    {BLOCK_CATEGORIES.map((category) => (
      <section key={category.id}>
        <h4 className="mb-1.5 px-0.5 text-[11px] font-bold text-slate-500">{category.label}</h4>
        <div className="grid grid-cols-2 gap-2">
          {BLOCK_CATALOG.filter((entry) => entry.category === category.id).map(({ type, name, description, icon: Icon }) => (
            <button
              key={type}
              type="button"
              draggable
              onDragStart={startDrag(`${DRAG_NEW}${type}`)}
              onClick={() => onAdd(type)}
              title={description}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/60 hover:text-indigo-800 cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-indigo-500"
            >
              <Icon className="w-5 h-5 text-indigo-600" aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      </section>
    ))}
    <section>
      <h4 className="mb-1.5 px-0.5 text-[11px] font-bold text-slate-500">Meus blocos</h4>
      {savedBlocksError ? (
        <p className="px-0.5 text-[11px] text-amber-700">{savedBlocksError}</p>
      ) : savedBlocks.length === 0 ? (
        <p className="px-0.5 text-[11px] leading-relaxed text-slate-500">Para reutilizar um bloco, selecione-o e use o ícone de marcador no painel de propriedades.</p>
      ) : (
        <ul className="space-y-1">
          {savedBlocks.map((saved) => (
            <li key={saved.id} className="flex items-center gap-1">
              <button type="button" draggable onDragStart={startDrag(`${DRAG_SAVED}${saved.id}`)} onClick={() => onAddSaved(saved)} className="flex min-w-0 flex-grow items-center gap-2 rounded-lg border border-slate-200 p-2 text-left hover:border-indigo-400 hover:bg-indigo-50/60 cursor-grab">
                <Bookmark className="w-4 h-4 shrink-0 text-indigo-600" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-slate-800">{saved.name}</span>
                  <span className="block text-[11px] text-slate-500">{BLOCK_NAMES[saved.block.type]}</span>
                </span>
              </button>
              <button type="button" onClick={() => onDeleteSaved(saved)} title={`Excluir "${saved.name}"`} aria-label={`Excluir ${saved.name} de Meus blocos`} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  </div>
);
