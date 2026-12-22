import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { escapeHtml, sanitizeRichText } from '../utils/security';

export interface RichTextEditorRef {
  execCommand: (command: string, value?: string) => void;
  insertText: (text: string) => void;
  getSelectionText: () => string;
  saveSelection: () => void;
  applyInlineStyle: (property: string, value: string) => boolean;
  /** Link around the cursor, if any. */
  currentLink: () => { href: string; text: string } | null;
  /** Updates the link around the cursor or puts a new one in place of the selection. `html` is the visible text, escaped. */
  applyLink: (href: string, html: string) => void;
  removeLink: () => void;
}

interface RichTextEditorProps {
  value: string;
  onChange: (newValue: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  /** Enter does not break the line. */
  singleLine?: boolean;
  ariaLabelledby?: string;
}

/** Pasted text without its original formatting, keeping the line breaks. */
export function plainTextToHtml(text: string, singleLine = false): string {
  const clean = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  return escapeHtml(singleLine ? clean.replace(/\s*\n\s*/g, ' ') : clean).replace(/\n/g, '<br>');
}

export const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(({
  value, onChange, placeholder = 'Digite o texto aqui…', className = '', minHeight = '110px', singleLine = false, ariaLabelledby,
}, ref) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string | null>(null);
  /** Last cursor or selection inside the editor; toolbar buttons and color pickers take the focus away. */
  const rangeRef = useRef<Range | null>(null);
  const [isEmpty, setIsEmpty] = useState(!value);

  const refreshEmpty = () => {
    const editor = editorRef.current;
    setIsEmpty(!editor || (!editor.textContent?.trim() && !editor.querySelector('li,img')));
  };

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || value === lastHtmlRef.current) return;
    const html = sanitizeRichText((value || '').replace(/\n/g, '<br/>'));
    // Don't rebuild the text (and lose the cursor) when it only differs in how it is written.
    if (editor.innerHTML !== html) {
      editor.innerHTML = html;
      rangeRef.current = null;
    }
    lastHtmlRef.current = value;
    refreshEmpty();
  }, [value]);

  const emit = () => {
    const editor = editorRef.current;
    if (!editor) return;
    refreshEmpty();
    const html = editor.textContent?.trim() || editor.querySelector('li,img') ? sanitizeRichText(editor.innerHTML) : '';
    if (html === lastHtmlRef.current) return;
    lastHtmlRef.current = html;
    onChange(html);
  };

  const saveSelection = () => {
    const selection = window.getSelection();
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) rangeRef.current = selection.getRangeAt(0).cloneRange();
  };

  /** Focuses the editor with the last selection, or with the cursor at the end. */
  const restoreSelection = (): Range | null => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection) return null;
    editor.focus();
    let range = rangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    return range;
  };

  const linkAtRange = (): HTMLAnchorElement | null => {
    const range = rangeRef.current;
    const editor = editorRef.current;
    if (!range || !editor?.contains(range.commonAncestorContainer)) return null;
    const node = range.commonAncestorContainer;
    const element = node instanceof Element ? node : node.parentElement;
    return element?.closest('a') || (element && element !== editor.parentElement && !range.collapsed && range.cloneContents().children.length === 1
      ? Array.from(element.querySelectorAll('a')).find((a) => range.intersectsNode(a)) || null
      : null);
  };

  const command = (name: string, argument = '') => {
    restoreSelection();
    // Tags instead of styled spans: they are what e-mail clients understand best.
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(name, false, argument);
    saveSelection();
    emit();
  };

  useImperativeHandle(ref, () => ({
    execCommand: command,
    insertText: (text) => command('insertText', text),
    getSelectionText: () => {
      const range = rangeRef.current;
      return range && editorRef.current?.contains(range.commonAncestorContainer) ? range.toString() : '';
    },
    saveSelection,
    applyInlineStyle: (property, styleValue) => {
      const range = restoreSelection();
      if (!range || range.collapsed) return false;
      const parent = range.commonAncestorContainer;
      const holder = parent instanceof HTMLElement ? parent : parent.parentElement;
      // Dragging the color picker fires many changes: reuse the wrapper instead of nesting one per change.
      if (holder?.tagName === 'SPAN' && holder !== editorRef.current && holder.textContent === range.toString()) {
        holder.style.setProperty(property, styleValue);
      } else {
        const wrapper = document.createElement('span');
        wrapper.style.setProperty(property, styleValue);
        wrapper.appendChild(range.extractContents());
        wrapper.querySelectorAll<HTMLElement>('[style]').forEach((el) => el.style.removeProperty(property));
        range.insertNode(wrapper);
        range.selectNodeContents(wrapper);
      }
      rangeRef.current = range.cloneRange();
      emit();
      return true;
    },
    currentLink: () => {
      const link = linkAtRange();
      return link ? { href: link.getAttribute('href') || '', text: link.textContent || '' } : null;
    },
    applyLink: (href, html) => {
      const link = linkAtRange();
      if (link) {
        link.setAttribute('href', href);
        if (escapeHtml(link.textContent || '') !== html) link.innerHTML = html;
        emit();
        return;
      }
      const range = restoreSelection();
      if (!range) return;
      const wasCollapsed = range.collapsed;
      const anchor = document.createElement('a');
      anchor.setAttribute('href', href);
      // Same words: keep their formatting inside the link.
      if (!range.collapsed && escapeHtml(range.toString().trim()) === html) anchor.appendChild(range.extractContents());
      else {
        range.deleteContents();
        anchor.innerHTML = html;
      }
      // A link added at the end of a word would stick to it.
      const before = document.createRange();
      before.selectNodeContents(editorRef.current as HTMLElement);
      before.setEnd(range.startContainer, range.startOffset);
      if (wasCollapsed && /\S$/.test(before.toString())) {
        const space = document.createTextNode(' ');
        range.insertNode(space);
        range.setStartAfter(space);
      }
      range.insertNode(anchor);
      range.setStartAfter(anchor);
      range.collapse(true);
      rangeRef.current = range.cloneRange();
      emit();
    },
    removeLink: () => {
      const link = linkAtRange();
      if (!link) return;
      link.replaceWith(...Array.from(link.childNodes));
      rangeRef.current = null;
      emit();
    },
  }));

  return (
    <div className="relative w-full">
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={!singleLine}
        aria-labelledby={ariaLabelledby}
        onInput={() => { saveSelection(); emit(); }}
        onBlur={emit}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onKeyDown={(e) => {
          const inList = (window.getSelection()?.anchorNode?.parentElement)?.closest('li');
          if (e.key !== 'Enter' || (inList && !singleLine)) return;
          e.preventDefault();
          // <br> spaces the same in every e-mail client; the <div> browsers insert does not.
          if (!singleLine) document.execCommand('insertLineBreak');
        }}
        onPaste={(e) => {
          e.preventDefault();
          const html = plainTextToHtml(e.clipboardData.getData('text/plain'), singleLine);
          if (html) document.execCommand('insertHTML', false, html);
          saveSelection();
          emit();
        }}
        style={{ minHeight }}
        className={`w-full p-2.5 text-xs leading-relaxed bg-white text-slate-800 outline-none max-h-80 overflow-y-auto ${className}`}
      />
      {isEmpty && <div className="absolute top-2.5 left-2.5 text-xs text-slate-400 pointer-events-none select-none">{placeholder}</div>}
    </div>
  );
});

RichTextEditor.displayName = 'RichTextEditor';
