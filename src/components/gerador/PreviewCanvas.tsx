import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bold, ChevronDown, ChevronUp, Copy, Eraser, GripVertical, Italic, Link2, Maximize2, Plus, SlidersHorizontal, Strikethrough, Trash2, Underline, ZoomIn, ZoomOut,
} from 'lucide-react';
import { normalizeLinkValue } from '../../data/blockProperties';
import { BLOCK_NAMES } from '../../data/blockNames';
import type { EmailBlock, EmailData } from '../../types';
import { getRenderSettings } from '../../utils/blockRenderer';
import { compileBlocksToHtml, generateSingleBlockHtml } from '../../utils/compiler';
import { plainTextToHtml } from '../RichTextEditor';
import { DRAG_MOVE } from './BlockPalette';

export interface PreviewCanvasHandle {
  /** Ends the text edit in progress; the value is already in the blocks. */
  commitInlineEdit: () => void;
}

interface PreviewCanvasProps {
  blocks: EmailBlock[];
  emailData: EmailData;
  selectedBlockId: string | null;
  onSelect: (id: string | null) => void;
  /** `field` is a block property or "columns.<index>.<property>". */
  onInlineEdit: (blockId: string, field: string, value: string) => void;
  device: 'desktop' | 'mobile';
  /** Moves a block to a position, counted before it is taken out of its place. */
  onMove: (id: string, index: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  /** Inserts what was dragged from the palette. */
  onDropPayload: (payload: string, index: number) => void;
  /** Opens the block picker to insert at a position. */
  onRequestAdd: (index: number) => void;
  onExpand: () => void;
  /** Keys pressed inside the e-mail, which lives in its own document. */
  onShortcut: (event: KeyboardEvent) => void;
  /** Small screens: opens the properties drawer. */
  onOpenProperties: () => void;
  /** Shown while there are no blocks. */
  emptyState: React.ReactNode;
}

interface Box { top: number; left: number; width: number; height: number }

/** Page area on each side of the card. */
const PAGE_MARGIN = 20;

const CANVAS_STYLES = `
[data-r9-top]{cursor:pointer;}
[data-r9-top]:hover{outline:1px dashed #818cf8;outline-offset:-1px;}
[data-r9-top].r9-selected{outline:2px solid #4f46e5;outline-offset:-2px;}
[data-r9-top].r9-selected [data-inline-edit]{cursor:text;}
[contenteditable="true"]{outline:2px solid #6366f1 !important;outline-offset:2px;cursor:text !important;}
`;

const SINGLE_LINE = /^(?:headerSubtitle|buttonLabel|imageCaption|coupon\w+|columns\.\d+\.buttonLabel)$/;
const PLAIN = /^(?:imageCaption|coupon\w+)$/;
const isButtonField = (field: string) => /buttonLabel$/.test(field);

export const PreviewCanvas = forwardRef<PreviewCanvasHandle, PreviewCanvasProps>((props, ref) => {
  const { blocks, emailData, selectedBlockId, device } = props;
  // Listeners inside the iframe are attached once; they read the current props from here.
  const latest = useRef(props);
  latest.current = props;

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const renderedRef = useRef(new Map<string, string>());
  const editingRef = useRef<{ blockId: string; field: string; element: HTMLElement } | null>(null);
  const selectionRef = useRef<Range | null>(null);
  const observerRef = useRef<ResizeObserver | null>(null);

  const [height, setHeight] = useState(400);
  const [zoom, setZoom] = useState<number | null>(null);
  const [available, setAvailable] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [dropY, setDropY] = useState<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [format, setFormat] = useState<{ top: number; left: number; canLink: boolean } | null>(null);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);

  const settings = getRenderSettings(emailData);
  const width = device === 'mobile' ? 375 : settings.contentWidth + PAGE_MARGIN * 2;
  const fit = available ? Math.min(1, available / width) : 1;
  const scale = zoom ?? fit;

  // The document is reloaded only when something outside the blocks changes, so typing,
  // moving and restyling never blink or lose the cursor.
  const shellKey = JSON.stringify([settings, blocks.length === 1 && blocks[0].type === 'html', blocks.map((b) => b.htmlCss || '').join(''), blocks.length === 0]);
  const srcDoc = useMemo(() => compileBlocksToHtml(blocks, emailData), [shellKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const frameDoc = () => frameRef.current?.contentDocument || null;

  const container = (doc: Document): Element | null =>
    doc.querySelector('.r9-page .r9-card > tbody > tr > td') || doc.querySelector('[role="article"]');

  const blockNode = (id: string): HTMLElement | null => {
    const doc = frameDoc();
    const root = doc && container(doc);
    return root ? (Array.from(root.children) as HTMLElement[]).find((node) => node.dataset.r9Top === id) || null : null;
  };

  /** The block around an element. Imported HTML may carry markers of its own, hence `data-r9-top`. */
  const blockIdAt = (target: EventTarget | null): string | null =>
    (target as Element | null)?.closest?.('[data-r9-top]')?.getAttribute('data-r9-top') || null;

  const measure = useCallback(() => {
    const id = latest.current.selectedBlockId;
    const node = id ? blockNode(id) : null;
    const rect = node?.getBoundingClientRect();
    setBox((prev) => {
      if (!rect) return null;
      const next = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
      return prev && prev.top === next.top && prev.left === next.left && prev.width === next.width && prev.height === next.height ? prev : next;
    });
    const article = frameDoc()?.querySelector('[role="article"]');
    if (article) setHeight(Math.max(160, Math.min(30000, Math.ceil(article.getBoundingClientRect().height))));
  }, []);

  /** Brings the iframe in line with the blocks, touching only what changed. */
  const sync = useCallback(() => {
    const doc = frameDoc();
    const root = doc && container(doc);
    if (!doc || !root) return;
    const { blocks: current, emailData: data, selectedBlockId: selected } = latest.current;
    const existing = new Map((Array.from(root.children) as HTMLElement[]).map((node) => [node.dataset.r9Top || '', node]));
    const rendered = new Map<string, string>();
    let cursor: Element | null = root.firstElementChild;
    current.forEach((block) => {
      const html = generateSingleBlockHtml(block, data);
      let node = existing.get(block.id);
      const isEditing = editingRef.current?.blockId === block.id;
      if (!node || (renderedRef.current.get(block.id) !== html && !isEditing)) {
        const holder = doc.createElement('div');
        holder.innerHTML = html;
        const fresh = holder.firstElementChild as HTMLElement | null;
        if (!fresh) return;
        fresh.dataset.r9Top = block.id;
        if (node) {
          if (cursor === node) cursor = fresh;
          node.replaceWith(fresh);
        }
        node = fresh;
      }
      existing.delete(block.id);
      rendered.set(block.id, isEditing ? '' : html);
      node.classList.toggle('r9-selected', block.id === selected);
      if (node === cursor) cursor = cursor.nextElementSibling;
      else root.insertBefore(node, cursor);
    });
    existing.forEach((node) => node.remove());
    renderedRef.current = rendered;
    measure();
  }, [measure]);

  useLayoutEffect(sync, [blocks, emailData, selectedBlockId, sync]);

  const commitInlineEdit = useCallback(() => {
    const active = editingRef.current;
    if (!active) return;
    editingRef.current = null;
    selectionRef.current = null;
    active.element.removeAttribute('contenteditable');
    setFormat(null);
    setLinkDraft(null);
    sync();
  }, [sync]);

  useImperativeHandle(ref, () => ({ commitInlineEdit }), [commitInlineEdit]);

  const emitEdit = () => {
    const active = editingRef.current;
    if (!active) return;
    const { element, field, blockId } = active;
    const value = PLAIN.test(field) ? element.innerText.replace(/\s*\n\s*/g, ' ').trim() : element.textContent?.trim() || element.querySelector('li') ? element.innerHTML : '';
    latest.current.onInlineEdit(blockId, field, value);
    measure();
  };

  const startEdit = (element: HTMLElement, point?: { x: number; y: number }) => {
    const blockId = blockIdAt(element);
    const field = element.dataset.inlineEdit;
    const doc = frameDoc();
    if (!doc || !blockId || !field || editingRef.current?.element === element) return;
    if (latest.current.blocks.find((b) => b.id === blockId)?.type === 'html') return;
    commitInlineEdit();
    editingRef.current = { blockId, field, element };
    element.contentEditable = 'true';
    element.focus();
    const selection = doc.getSelection();
    const range = (point && doc.caretRangeFromPoint?.(point.x, point.y)) || null;
    if (range && element.contains(range.startContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else if (!selection?.rangeCount || !element.contains(selection.anchorNode)) {
      const end = doc.createRange();
      end.selectNodeContents(element);
      end.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(end);
    }
  };

  const updateFormat = () => {
    const doc = frameDoc();
    const active = editingRef.current;
    const selection = doc?.getSelection();
    if (!active || PLAIN.test(active.field) || !selection?.rangeCount || selection.isCollapsed || !active.element.contains(selection.anchorNode)) {
      setFormat(null);
      setLinkDraft(null);
      return;
    }
    const range = selection.getRangeAt(0);
    selectionRef.current = range.cloneRange();
    const rect = range.getBoundingClientRect();
    setFormat({ top: rect.top - 42, left: rect.left + rect.width / 2, canLink: !isButtonField(active.field) });
  };

  const applyFormat = (command: string, value = '') => {
    const doc = frameDoc();
    const active = editingRef.current;
    if (!doc || !active) return;
    active.element.focus();
    if (selectionRef.current) {
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(selectionRef.current);
    }
    doc.execCommand('styleWithCSS', false, 'false');
    doc.execCommand(command, false, value);
    emitEdit();
    updateFormat();
  };

  /** Where something dropped at this height goes. */
  const dropTarget = (y: number): { index: number; y: number } => {
    const rects = latest.current.blocks.map((block) => blockNode(block.id)?.getBoundingClientRect());
    for (let i = 0; i < rects.length; i += 1) {
      const rect = rects[i];
      if (rect && y < rect.top + rect.height / 2) return { index: i, y: rect.top };
    }
    return { index: rects.length, y: rects[rects.length - 1]?.bottom ?? PAGE_MARGIN };
  };

  const drop = (payload: string, index: number) => {
    setDropY(null);
    if (payload.startsWith(DRAG_MOVE)) latest.current.onMove(payload.slice(DRAG_MOVE.length), index);
    else latest.current.onDropPayload(payload, index);
  };

  const handleLoad = () => {
    const doc = frameDoc();
    const root = doc && container(doc);
    if (!doc || !root) return;
    const style = doc.createElement('style');
    style.textContent = CANVAS_STYLES;
    doc.head.appendChild(style);
    root.replaceChildren();
    renderedRef.current.clear();
    editingRef.current = null;
    sync();

    observerRef.current?.disconnect();
    const article = doc.querySelector('[role="article"]');
    if (article && typeof ResizeObserver !== 'undefined') {
      observerRef.current = new ResizeObserver(() => measure());
      observerRef.current.observe(article);
    }

    doc.addEventListener('click', (event) => {
      const target = event.target as Element | null;
      // Nothing in the editor navigates: the canvas would be replaced by the page.
      if (target?.closest?.('a,area,button,input')) event.preventDefault();
      if (editingRef.current?.element.contains(target)) return;
      commitInlineEdit();
      const id = blockIdAt(target);
      const wasSelected = id !== null && id === latest.current.selectedBlockId;
      latest.current.onSelect(id);
      // Second click on the same block goes into the text.
      const editable = target?.closest?.<HTMLElement>('[data-inline-edit]');
      if (wasSelected && editable) startEdit(editable, { x: event.clientX, y: event.clientY });
    });
    doc.addEventListener('dblclick', (event) => {
      const editable = (event.target as Element | null)?.closest?.<HTMLElement>('[data-inline-edit]');
      if (editable) startEdit(editable, { x: event.clientX, y: event.clientY });
    });
    doc.addEventListener('input', emitEdit);
    doc.addEventListener('selectionchange', updateFormat);
    doc.addEventListener('paste', (event) => {
      if (!editingRef.current) return;
      event.preventDefault();
      const html = plainTextToHtml(event.clipboardData?.getData('text/plain') || '', SINGLE_LINE.test(editingRef.current.field));
      if (html) doc.execCommand('insertHTML', false, html);
    });
    doc.addEventListener('keydown', (event) => {
      const active = editingRef.current;
      if (!active) {
        latest.current.onShortcut(event);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        commitInlineEdit();
      } else if (event.key === 'Enter') {
        const inList = Boolean((doc.getSelection()?.anchorNode?.parentElement)?.closest('li'));
        if (inList) return;
        event.preventDefault();
        // <br> spaces the same in every client; <div>/<p> do not.
        if (SINGLE_LINE.test(active.field)) commitInlineEdit();
        else doc.execCommand('insertLineBreak');
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        commitInlineEdit();
        latest.current.onShortcut(event);
      }
    });
    doc.addEventListener('dragover', (event) => {
      event.preventDefault();
      setDropY(dropTarget(event.clientY).y);
    });
    doc.addEventListener('drop', (event) => {
      event.preventDefault();
      drop(event.dataTransfer?.getData('text/plain') || '', dropTarget(event.clientY).index);
    });
  };

  useEffect(() => () => observerRef.current?.disconnect(), []);

  // Clicking elsewhere in the app ends the edit; the format bar belongs to the edit.
  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest?.('[data-r9-format]')) commitInlineEdit();
    };
    window.addEventListener('mousedown', onMouseDown, true);
    return () => window.removeEventListener('mousedown', onMouseDown, true);
  }, [commitInlineEdit]);

  useEffect(() => {
    const clear = () => setDropY(null);
    window.addEventListener('dragend', clear);
    return () => window.removeEventListener('dragend', clear);
  }, []);

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const update = () => setAvailable(Math.max(280, workspace.clientWidth - 32));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(measure, [width, height, measure]);

  // A block chosen in the structure list may be out of sight.
  useEffect(() => {
    const workspace = workspaceRef.current;
    const frame = frameRef.current;
    const rect = selectedBlockId ? blockNode(selectedBlockId)?.getBoundingClientRect() : null;
    if (!workspace || !frame || !rect) return;
    const offset = frame.getBoundingClientRect().top - workspace.getBoundingClientRect().top;
    const top = offset + rect.top * scale;
    const bottom = offset + rect.bottom * scale;
    if (bottom < 60 || top > workspace.clientHeight - 60) workspace.scrollTo({ top: workspace.scrollTop + top - 80, behavior: 'smooth' });
  }, [selectedBlockId]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = blocks.findIndex((block) => block.id === selectedBlockId);
  const selected = index >= 0 ? blocks[index] : null;
  // The bar follows the top of the block, or the top of the screen when the block is taller than it.
  const barTop = box ? Math.max(box.top - 38, Math.min((scrollTop - 40) / scale, box.top + box.height - 40)) : 0;

  const barButton = (label: string, glyph: React.ReactNode, onClick: () => void, disabled = false, className = '') => (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={`p-1.5 rounded-md text-slate-200 hover:bg-slate-700 hover:text-white disabled:opacity-30 cursor-pointer ${className}`}>{glyph}</button>
  );
  const addButton = (top: number, at: number, label: string) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => props.onRequestAdd(at)}
      style={{ top: top - 12, left: (box?.left ?? 0) + (box?.width ?? 0) / 2 - 12 }}
      className="pointer-events-auto absolute flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-md hover:bg-indigo-700 hover:scale-110 transition-transform cursor-pointer"
    >
      <Plus className="w-4 h-4" />
    </button>
  );

  return (
    <div className="flex-grow h-full flex flex-col bg-slate-100 relative overflow-hidden">
      <div className="h-10 px-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
        <p className="truncate text-[11px] text-slate-500">{selected ? 'Clique de novo no texto para escrever direto no e-mail.' : 'Clique em um bloco para editar.'}</p>
        <div className="flex items-center gap-1 shrink-0 text-slate-600">
          <button type="button" aria-label="Diminuir zoom" title="Diminuir zoom" onClick={() => setZoom(Math.max(0.4, Math.round((scale - 0.1) * 10) / 10))} className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"><ZoomOut className="w-3.5 h-3.5" /></button>
          <button type="button" title="Ajustar à tela" onClick={() => setZoom(null)} className="w-11 text-center text-[11px] font-mono hover:text-indigo-600 cursor-pointer">{Math.round(scale * 100)}%</button>
          <button type="button" aria-label="Aumentar zoom" title="Aumentar zoom" onClick={() => setZoom(Math.min(2, Math.round((scale + 0.1) * 10) / 10))} className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"><ZoomIn className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={props.onExpand} title="Ver como será enviado" className="ml-1 flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 cursor-pointer"><Maximize2 className="w-3.5 h-3.5" /> Visualizar</button>
        </div>
      </div>

      <div
        ref={workspaceRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        onClick={(e) => { if (e.target === e.currentTarget) props.onSelect(null); }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          drop(e.dataTransfer.getData('text/plain'), blocks.length);
        }}
        className="flex-grow overflow-auto px-4 pt-10 pb-28"
        style={{ backgroundColor: '#e2e8f0' }}
      >
        {blocks.length === 0 ? props.emptyState : (
          <div className="mx-auto shadow-xl" style={{ width: width * scale, height: height * scale }}>
            <div className="relative origin-top-left" style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}>
              <iframe ref={frameRef} title="E-mail em edição" srcDoc={srcDoc} onLoad={handleLoad} scrolling="no" className="block border-0 bg-white" style={{ width, height }} />
              <div className="pointer-events-none absolute inset-0">
                {selected && box && dropY === null && (
                  <>
                    {addButton(box.top, index, 'Adicionar bloco acima')}
                    {addButton(box.top + box.height, index + 1, 'Adicionar bloco abaixo')}
                    <div role="toolbar" aria-label={`Ações do bloco ${BLOCK_NAMES[selected.type]}`} style={{ top: barTop, right: Math.max(0, width - box.left - box.width) }} className="pointer-events-auto absolute flex items-center rounded-lg bg-slate-900 px-1 py-0.5 shadow-lg">
                      <span
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', `${DRAG_MOVE}${selected.id}`);
                        }}
                        title="Arraste para mover"
                        className="flex items-center gap-1 py-1.5 pl-1 pr-2 text-[11px] font-semibold text-white cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="w-3.5 h-3.5 text-slate-400" /> {BLOCK_NAMES[selected.type]}
                      </span>
                      {barButton('Mover para cima', <ChevronUp className="w-3.5 h-3.5" />, () => props.onMove(selected.id, index - 1), index === 0)}
                      {barButton('Mover para baixo', <ChevronDown className="w-3.5 h-3.5" />, () => props.onMove(selected.id, index + 2), index === blocks.length - 1)}
                      {barButton('Duplicar', <Copy className="w-3.5 h-3.5" />, () => props.onDuplicate(selected.id))}
                      {barButton('Excluir', <Trash2 className="w-3.5 h-3.5" />, () => props.onDelete(selected.id), false, 'hover:!bg-rose-600')}
                      {barButton('Editar propriedades', <SlidersHorizontal className="w-3.5 h-3.5" />, props.onOpenProperties, false, 'lg:hidden')}
                    </div>
                  </>
                )}
                {dropY !== null && (
                  <div className="absolute inset-x-3 flex items-center" style={{ top: dropY - 2 }}>
                    <span className="h-1 flex-grow rounded bg-indigo-600" />
                  </div>
                )}
                {format && (
                  <div data-r9-format style={{ top: format.top, left: Math.max(110, Math.min(format.left, width - 110)) }} className="pointer-events-auto absolute z-10 flex -translate-x-1/2 items-center rounded-lg bg-slate-900 px-1 py-0.5 shadow-lg" onMouseDown={(e) => { if (!(e.target as Element).closest('input')) e.preventDefault(); }}>
                    {linkDraft !== null ? (
                      <form
                        className="flex items-center gap-1 p-0.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const href = normalizeLinkValue(linkDraft);
                          if (href) applyFormat('createLink', href);
                          else if (!linkDraft.trim()) applyFormat('unlink');
                          else return;
                          setLinkDraft(null);
                        }}
                      >
                        <input autoFocus aria-label="Endereço do link" value={linkDraft} onChange={(e) => setLinkDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setLinkDraft(null); }} placeholder="www.seusite.com.br" className="w-44 rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-900 outline-none" />
                        <button type="submit" className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-bold text-white cursor-pointer">Ok</button>
                      </form>
                    ) : (
                      <>
                        {barButton('Negrito', <Bold className="w-3.5 h-3.5" />, () => applyFormat('bold'))}
                        {barButton('Itálico', <Italic className="w-3.5 h-3.5" />, () => applyFormat('italic'))}
                        {format.canLink && barButton('Sublinhado', <Underline className="w-3.5 h-3.5" />, () => applyFormat('underline'))}
                        {format.canLink && barButton('Tachado', <Strikethrough className="w-3.5 h-3.5" />, () => applyFormat('strikeThrough'))}
                        {format.canLink && barButton('Link', <Link2 className="w-3.5 h-3.5" />, () => {
                          const node = selectionRef.current?.commonAncestorContainer;
                          setLinkDraft((node?.nodeType === 1 ? (node as Element) : node?.parentElement)?.closest('a')?.getAttribute('href') || '');
                        })}
                        {barButton('Limpar formatação', <Eraser className="w-3.5 h-3.5" />, () => applyFormat('removeFormat'))}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

PreviewCanvas.displayName = 'PreviewCanvas';
