import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import {
  BlocksSidebar, BlockSelectorModal, BrandKitModal, EditorTopBar, EmailSettingsPanel, PreviewCanvas, PropertiesPanel, SaveBlockModal, SaveTemplateModal, StarterGrid, StarterModal,
} from '../components/gerador';
import type { PreviewCanvasHandle } from '../components/gerador';
import type { ImportedEmail } from '../components/gerador/ImportModal';
import { DRAG_NEW, DRAG_SAVED } from '../components/gerador/BlockPalette';
import { Toast, type ToastKind } from '../components/ui/Toast';
import { BLOCK_CATALOG } from '../data/blockCatalog';
import { BLOCK_NAMES } from '../data/blockNames';
import { sanitizeBlockPropertyUpdate } from '../data/blockProperties';
import type { StarterTemplate } from '../data/starterTemplates';
import { useDraftAutosave, withCompiledHtml } from '../hooks/useDraftAutosave';
import { useEditorHistory } from '../hooks/useEditorHistory';
import type { BlockType, EmailBlock, EmailData, Screen, TransitionType } from '../types';
import { generateBlockId, normalizeBlock, normalizeBlocks } from '../utils/blockNormalizer';
import { applyBrandKitToBlocks, createDefaultBlock, DEFAULT_BRAND_KIT, type BrandKit } from '../utils/brandKit';
import type { ChecklistIssue } from '../utils/emailChecklist';
import { compileTransportHtml } from '../utils/emailCompiler';
import { importEmail, parseHtmlToBlocks } from '../utils/htmlParser';
import { formatBytes, normalizeImageDetailed } from '../utils/imageNormalizer';
import { checkImageSize, uploadImage } from '../utils/imageUploader';
import { createSavedBlock, deleteSavedBlock, listSavedBlocks, loadBrandKit, saveBrandKit, type SavedBlock } from '../utils/personalLibraryStore';
import {
  createDocumentId, deleteSavedTemplate, getOrCreateSessionDraftId, getTemplateLibraryContext, listSavedTemplates, loadDraft, rememberSessionDraftId, restoreTemplateVersion, saveDraft, saveTemplateDocument,
  type TemplateDocument, type TemplateLibraryContext,
} from '../utils/templateStore';

// Opened on demand; keeping them out of the first load makes the editor start faster.
const ExportModal = lazy(() => import('../components/gerador/ExportModal').then((m) => ({ default: m.ExportModal })));
const ImportModal = lazy(() => import('../components/gerador/ImportModal').then((m) => ({ default: m.ImportModal })));
const PreviewModal = lazy(() => import('../components/gerador/PreviewModal').then((m) => ({ default: m.PreviewModal })));
const TemplateManagerModal = lazy(() => import('../components/gerador/TemplateManagerModal').then((m) => ({ default: m.TemplateManagerModal })));

interface GeradorProScreenProps {
  emailData: EmailData;
  setEmailData: React.Dispatch<React.SetStateAction<EmailData>>;
  onNavigate: (screen: Screen, transition?: TransitionType) => void;
  initialTemplateToUse?: TemplateDocument | null;
  onInitialTemplateHandled?: () => void;
  initialTemplateToEdit?: TemplateDocument | null;
  onInitialTemplateEditHandled?: () => void;
  onSignOut: () => Promise<void>;
}

interface Snapshot { blocks: EmailBlock[]; data: EmailData }
type Dialog = 'export' | 'preview' | 'import' | 'library' | 'save-template' | 'brand-kit' | 'new' | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/** Fields of an e-mail that start clean in a new document. */
const blankData = (current: EmailData): EmailData => ({
  ...current, subject: '', preheader: '', bodyBgColor: undefined, contentBgColor: undefined, linkColor: undefined, contentWidthPx: undefined, customCodeHtml: '', contentSource: 'blocks',
});

/** Copy with ids of its own, so the same block can be inserted many times. */
function cloneBlock(block: EmailBlock): EmailBlock | null {
  return normalizeBlock({ ...JSON.parse(JSON.stringify(block)), id: generateBlockId() });
}

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element?.tagName && (/^(?:INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable));
}

export const GeradorProScreen: React.FC<GeradorProScreenProps> = ({
  emailData, setEmailData, onNavigate, initialTemplateToUse = null, onInitialTemplateHandled, initialTemplateToEdit = null, onInitialTemplateEditHandled, onSignOut,
}) => {
  // ------------------------------------------------------------- document
  const [documentId, setDocumentId] = useState(() => (UUID.test(emailData.documentId || '') ? emailData.documentId! : ''));
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  /** Shared template being edited; the work in progress stays private until published. */
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<EmailBlock[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  // Current values for handlers that run between renders (iframe events, saving after an edit).
  const blocksRef = useRef(blocks);
  const dataRef = useRef(emailData);
  dataRef.current = emailData;
  const canvasRef = useRef<PreviewCanvasHandle | null>(null);

  const history = useEditorHistory<Snapshot>({ blocks, data: emailData });
  const { push, reset } = history;
  const { saveStatus, setSaveStatus, lastSavedTime, noteSaved, markStored } = useDraftAutosave({
    blocks, emailData, documentId, sourceTemplateId: editingTemplateId, enabled: loadState === 'ready',
  });

  // --------------------------------------------------------------- UI state
  const [dialog, setDialog] = useState<Dialog>(null);
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [device, setDevice] = useState<'desktop' | 'mobile'>(() => (window.innerWidth < 640 ? 'mobile' : 'desktop'));
  const [toast, setToast] = useState<{ message: string; kind: ToastKind; id: number } | null>(null);
  const showToast = useCallback((message: string, kind: ToastKind = 'success') => setToast({ message, kind, id: Date.now() }), []);
  const closeToast = useCallback(() => setToast(null), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  // ------------------------------------------------------- changing content
  const applyData = useCallback((data: EmailData) => {
    dataRef.current = data;
    setEmailData(data);
  }, [setEmailData]);

  /** Single way to change the blocks. `key` groups quick edits of the same field into one undo step. */
  const commit = useCallback((next: EmailBlock[], key?: string) => {
    blocksRef.current = next;
    setBlocks(next);
    push({ blocks: next, data: dataRef.current }, key);
  }, [push]);

  const changeData = useCallback((patch: Partial<EmailData>) => {
    const next = { ...dataRef.current, ...patch };
    applyData(next);
    push({ blocks: blocksRef.current, data: next }, `data:${Object.keys(patch).join()}`);
  }, [applyData, push]);

  const updateBlock = useCallback((id: string, props: Partial<EmailBlock>, field?: string) => {
    const safe = sanitizeBlockPropertyUpdate(props);
    const keys = Object.keys(safe);
    if (!keys.length || !blocksRef.current.some((block) => block.id === id)) return;
    commit(blocksRef.current.map((block) => (block.id === id ? { ...block, ...safe } : block)), `${id}:${field || keys.join()}`);
  }, [commit]);

  /** Text typed in the canvas; cells of a columns block are addressed as "columns.<index>.<field>". */
  const handleInlineEdit = useCallback((id: string, field: string, value: string) => {
    const cell = field.match(/^columns\.(\d+)\.(text|buttonLabel)$/);
    if (!cell) {
      updateBlock(id, { [field]: value }, field);
      return;
    }
    const columns = blocksRef.current.find((block) => block.id === id)?.columns;
    if (columns?.[Number(cell[1])]) updateBlock(id, { columns: columns.map((item, i) => (i === Number(cell[1]) ? { ...item, [cell[2]]: value } : item)) }, field);
  }, [updateBlock]);

  const insertBlocks = useCallback((added: EmailBlock[], index?: number) => {
    if (!added.length) return;
    canvasRef.current?.commitInlineEdit();
    const current = blocksRef.current;
    const selected = current.findIndex((block) => block.id === selectedBlockId);
    const at = index ?? (selected >= 0 ? selected + 1 : current.length);
    commit([...current.slice(0, at), ...added, ...current.slice(at)]);
    setSelectedBlockId(added[0].id);
  }, [commit, selectedBlockId]);

  const moveBlock = useCallback((id: string, index: number) => {
    canvasRef.current?.commitInlineEdit();
    const current = blocksRef.current;
    const from = current.findIndex((block) => block.id === id);
    if (from < 0 || index === from || index === from + 1) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(index > from ? index - 1 : Math.max(0, index), 0, moved);
    commit(next);
    setSelectedBlockId(id);
  }, [commit]);

  const duplicateBlock = useCallback((id: string) => {
    canvasRef.current?.commitInlineEdit();
    const index = blocksRef.current.findIndex((block) => block.id === id);
    const copy = index >= 0 ? cloneBlock(blocksRef.current[index]) : null;
    if (copy) insertBlocks([copy], index + 1);
  }, [insertBlocks]);

  const deleteBlock = useCallback((id: string) => {
    canvasRef.current?.commitInlineEdit();
    const current = blocksRef.current;
    const index = current.findIndex((block) => block.id === id);
    if (index < 0) return;
    const next = current.filter((block) => block.id !== id);
    commit(next);
    setSelectedBlockId((selected) => (selected === id ? next[Math.min(index, next.length - 1)]?.id || null : selected));
    showToast('Bloco excluído. Ctrl+Z traz de volta.', 'info');
  }, [commit, showToast]);

  const travel = useCallback((step: () => Snapshot | null) => {
    canvasRef.current?.commitInlineEdit();
    const snapshot = step();
    if (!snapshot) return;
    blocksRef.current = snapshot.blocks;
    setBlocks(snapshot.blocks);
    applyData({ ...snapshot.data, documentId: dataRef.current.documentId });
    setSelectedBlockId((selected) => (snapshot.blocks.some((block) => block.id === selected) ? selected : null));
  }, [applyData]);
  const { undo, redo } = history;
  const handleUndo = useCallback(() => travel(undo), [travel, undo]);
  const handleRedo = useCallback(() => travel(redo), [travel, redo]);

  // --------------------------------------------------------- opening e-mails
  /** Puts an e-mail in the editor. `stored`: it is already in the cloud exactly like this. */
  const openDocument = useCallback((id: string, nextBlocks: EmailBlock[], data: EmailData, templateId: string | null, stored: boolean) => {
    const ready: EmailData = { ...data, documentId: id, contentSource: 'blocks' };
    blocksRef.current = nextBlocks;
    setDocumentId(id);
    setEditingTemplateId(templateId);
    setBlocks(nextBlocks);
    applyData(ready);
    reset({ blocks: nextBlocks, data: ready });
    setSelectedBlockId(null);
    if (stored) markStored(nextBlocks, ready, templateId);
    setLoadState('ready');
    void rememberSessionDraftId(id).catch(() => { /* Only affects what a page reload opens. */ });
  }, [applyData, markStored, reset]);

  useEffect(() => {
    if (loadState === 'ready') return;
    let active = true;
    setLoadState('loading');
    (async () => {
      const id = documentId || await getOrCreateSessionDraftId();
      const draft = await loadDraft(id);
      if (!active) return;
      if (draft) openDocument(id, draft.blocks, { ...dataRef.current, ...draft.emailData }, draft.sourceTemplateId || null, true);
      else openDocument(id, [], blankData(dataRef.current), null, true);
    })().catch(() => { if (active) setLoadState('error'); });
    return () => { active = false; };
    // Runs once per attempt; later documents are opened by openDocument.
  }, [loadAttempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveNow = useCallback(async () => {
    canvasRef.current?.commitInlineEdit();
    if (loadState !== 'ready' || saveStatus === 'saved') return;
    await saveDraft(blocksRef.current, withCompiledHtml(blocksRef.current, dataRef.current, documentId), documentId, editingTemplateId);
    markStored(blocksRef.current, dataRef.current, editingTemplateId);
  }, [documentId, editingTemplateId, loadState, markStored, saveStatus]);

  /** Saves what is open before replacing it with another e-mail. */
  const leaveCurrent = async (): Promise<boolean> => {
    try {
      await saveNow();
      return true;
    } catch {
      return window.confirm('Não foi possível salvar o e-mail atual na nuvem. Continuar e perder as últimas alterações?');
    }
  };

  const startNew = async (starter: StarterTemplate | null) => {
    if (!await leaveCurrent()) return;
    const built = starter?.build(brandKit);
    openDocument(createDocumentId(), built?.blocks || [], { ...blankData(dataRef.current), ...built?.data }, null, !starter);
    setDialog(null);
  };

  /** With an empty e-mail there is nothing to preserve: the model fills the open document. */
  const fillWithStarter = (starter: StarterTemplate) => {
    const built = starter.build(brandKit);
    applyData({ ...dataRef.current, ...built.data, subject: dataRef.current.subject || built.data.subject });
    commit(built.blocks);
  };

  const openTemplate = async (template: TemplateDocument, edit: boolean) => {
    const content = template.blocks?.length ? normalizeBlocks(template.blocks) : parseHtmlToBlocks(template.emailData.customCodeHtml || '');
    if (!content.length) {
      showToast('Este modelo está vazio ou em um formato que não conseguimos abrir.', 'error');
      return;
    }
    if (!await leaveCurrent()) return;
    openDocument(createDocumentId(), JSON.parse(JSON.stringify(content)) as EmailBlock[], { ...blankData(dataRef.current), ...template.emailData, subject: template.subject }, edit ? template.id : null, false);
    setDialog(null);
    showToast(edit ? `Editando o modelo "${template.name}". Publique para atualizar a biblioteca.` : `Cópia de "${template.name}" criada. O original não muda.`);
  };

  // Template chosen in the Início or Biblioteca screens.
  const handledTemplateRef = useRef<TemplateDocument | null>(null);
  useEffect(() => {
    const template = initialTemplateToEdit || initialTemplateToUse;
    if (!template || loadState !== 'ready' || handledTemplateRef.current === template) return;
    handledTemplateRef.current = template;
    void openTemplate(template, Boolean(initialTemplateToEdit)).finally(() => {
      onInitialTemplateHandled?.();
      onInitialTemplateEditHandled?.();
    });
  }, [initialTemplateToEdit, initialTemplateToUse, loadState]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleImport = ({ blocks: imported, data }: ImportedEmail) => {
    const { subject, ...rest } = data;
    // The imported e-mail replaces the content; a subject already written here is kept.
    applyData({ ...blankData(dataRef.current), ...rest, subject: dataRef.current.subject || subject || '' });
    commit(imported);
    setSelectedBlockId(null);
    setDialog(null);
    showToast(imported.length === 1 && imported[0].type === 'html' ? 'E-mail importado com o design original.' : `E-mail importado em ${imported.length} blocos.`);
  };

  const convertHtmlBlock = (block: EmailBlock) => {
    const { blocks: converted, settings } = importEmail(`<html><head><style>${block.htmlCss || ''}</style></head><body>${block.html || ''}</body></html>`);
    if (!converted.length) {
      showToast('Não encontramos conteúdo para converter neste HTML.', 'error');
      return;
    }
    // Colors of the page only make sense when this block is the whole e-mail.
    if (blocksRef.current.length === 1) applyData({ ...dataRef.current, ...settings });
    commit(blocksRef.current.flatMap((item) => (item.id === block.id ? converted : [item])));
    setSelectedBlockId(converted[0].id);
    showToast(`HTML convertido em ${converted.length} blocos. Ctrl+Z volta ao original.`);
  };

  // --------------------------------------------------------- shared library
  const [templates, setTemplates] = useState<TemplateDocument[]>([]);
  const [libraryContext, setLibraryContext] = useState<TemplateLibraryContext | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const [list, context] = await Promise.all([listSavedTemplates(), getTemplateLibraryContext()]);
      setTemplates(list);
      setLibraryContext(context);
    } catch (error) {
      setLibraryError(errorText(error, 'Não foi possível carregar a biblioteca.'));
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  const openSaveTemplate = useCallback(() => {
    canvasRef.current?.commitInlineEdit();
    if (!blocksRef.current.length) {
      showToast('Adicione conteúdo antes de publicar na biblioteca.', 'error');
      return;
    }
    setDialog('save-template');
  }, [showToast]);

  // Name and description of the model being edited come from the library.
  useEffect(() => { if (editingTemplateId) void refreshLibrary(); }, [editingTemplateId, refreshLibrary]);

  const publishTemplate = async (name: string, description: string): Promise<boolean> => {
    if (!name.trim() || !description.trim()) return false;
    const current = blocksRef.current;
    const data = withCompiledHtml(current, dataRef.current, documentId);
    setSaveStatus('saving');
    try {
      // The template goes first: a failure to save the private draft must not block it.
      const saved = await saveTemplateDocument({
        id: editingTemplateId || createDocumentId(), name: name.trim(), description: description.trim(), subject: data.subject || 'E-mail sem assunto', blocks: current, emailData: data,
      });
      setEditingTemplateId(saved.id);
      try {
        await saveDraft(current, data, documentId, saved.id);
        markStored(current, dataRef.current, saved.id);
        noteSaved();
        showToast('Modelo publicado na biblioteca compartilhada.');
      } catch (error) {
        setSaveStatus('error');
        showToast(`O modelo foi publicado, mas o seu rascunho não foi salvo. ${errorText(error, '')}`, 'error');
      }
      void refreshLibrary();
      return true;
    } catch (error) {
      setSaveStatus('error');
      // The modal shows the actual database error, needed to diagnose permission and network failures.
      throw error instanceof Error ? error : new Error('Falha desconhecida ao publicar o modelo. Confira a conexão.');
    }
  };

  const removeTemplate = async (id: string) => {
    try {
      await deleteSavedTemplate(id);
      if (id === editingTemplateId) setEditingTemplateId(null);
      await refreshLibrary();
      showToast('Modelo excluído da biblioteca.');
    } catch (error) {
      showToast(errorText(error, 'Não foi possível excluir o modelo.'), 'error');
    }
  };

  const restoreVersion = async (templateId: string, versionId: string) => {
    try {
      const restored = await restoreTemplateVersion(templateId, versionId);
      if (!restored) return;
      void refreshLibrary();
      await openTemplate(restored, true);
      showToast('Versão restaurada como a versão atual.');
    } catch (error) {
      showToast(errorText(error, 'Não foi possível restaurar a versão.'), 'error');
    }
  };

  // ------------------------------------------------- brand kit, saved blocks
  const [brandKit, setBrandKit] = useState<BrandKit>(DEFAULT_BRAND_KIT);
  const [brandKitError, setBrandKitError] = useState<string | null>(null);
  const [brandKitLoading, setBrandKitLoading] = useState(true);
  const [savedBlocks, setSavedBlocks] = useState<SavedBlock[]>([]);
  const [savedBlocksError, setSavedBlocksError] = useState<string | null>(null);
  const [blockToSave, setBlockToSave] = useState<EmailBlock | null>(null);

  useEffect(() => {
    let active = true;
    loadBrandKit()
      .then((kit) => { if (active) setBrandKit(kit); })
      .catch((error) => { if (active) setBrandKitError(errorText(error, 'Não foi possível carregar o kit da marca.')); })
      .finally(() => { if (active) setBrandKitLoading(false); });
    listSavedBlocks()
      .then((list) => { if (active) setSavedBlocks(list); })
      .catch((error) => { if (active) setSavedBlocksError(errorText(error, 'Não foi possível carregar seus blocos.')); });
    return () => { active = false; };
  }, []);

  const addBlock = useCallback((type: BlockType, index?: number) => insertBlocks([createDefaultBlock(type, generateBlockId(), brandKit)], index), [brandKit, insertBlocks]);
  const addSaved = useCallback((saved: SavedBlock, index?: number) => {
    const copy = cloneBlock(saved.block);
    if (copy) insertBlocks([copy], index);
  }, [insertBlocks]);

  const handleDropPayload = (payload: string, index: number) => {
    if (payload.startsWith(DRAG_NEW)) {
      const entry = BLOCK_CATALOG.find((item) => item.type === payload.slice(DRAG_NEW.length));
      if (entry) addBlock(entry.type, index);
    } else if (payload.startsWith(DRAG_SAVED)) {
      const saved = savedBlocks.find((item) => item.id === payload.slice(DRAG_SAVED.length));
      if (saved) addSaved(saved, index);
    }
  };

  const removeSaved = async (saved: SavedBlock) => {
    if (!window.confirm(`Excluir "${saved.name}" de Meus blocos? Os e-mails que já usam este bloco não mudam.`)) return;
    try {
      await deleteSavedBlock(saved.id);
      setSavedBlocks((list) => list.filter((item) => item.id !== saved.id));
    } catch (error) {
      showToast(errorText(error, 'Não foi possível excluir o bloco.'), 'error');
    }
  };

  const saveReusable = async (name: string) => {
    if (!blockToSave) return;
    const saved = await createSavedBlock(name, blocksRef.current.find((block) => block.id === blockToSave.id) || blockToSave);
    setSavedBlocks((list) => [saved, ...list]);
    setSavedBlocksError(null);
    setBlockToSave(null);
    showToast(`"${saved.name}" salvo em Meus blocos.`);
  };

  const storeBrandKit = async (kit: BrandKit, applyToEmail: boolean) => {
    const saved = await saveBrandKit(kit);
    setBrandKit(saved);
    setBrandKitError(null);
    if (applyToEmail) commit(applyBrandKitToBlocks(blocksRef.current, saved));
    setDialog(null);
    showToast(applyToEmail ? 'Kit da marca salvo e aplicado. Ctrl+Z desfaz a aplicação.' : 'Kit da marca salvo. Os próximos blocos usarão estas cores.');
  };

  // ---------------------------------------------------------------- images
  /** Optimizes (resize and compress) and hosts an image; null when it failed, with the reason shown. */
  const hostImage = useCallback(async (source: File | string): Promise<string | null> => {
    if (source instanceof File) {
      // Large photos are fine: they are compressed before the upload limit applies.
      const check = source.type.startsWith('image/') ? checkImageSize(source, 15) : { valid: false, message: 'Escolha uma imagem PNG, JPG, WEBP ou GIF.' };
      if (!check.valid) {
        showToast(check.message || 'Imagem inválida.', 'error');
        return null;
      }
    }
    try {
      const optimized = await normalizeImageDetailed(source, 1200);
      if (typeof source === 'string' && optimized.format === 'original') {
        showToast('O site de origem não permite otimizar esta imagem. Baixe o arquivo e envie pelo botão "Trocar".', 'error');
        return null;
      }
      const uploaded = await uploadImage(optimized.dataUrl, source instanceof File ? source.name : 'imagem');
      const saved = optimized.originalBytes - optimized.finalBytes;
      showToast(saved > 10 * 1024 ? `Imagem enviada, de ${formatBytes(optimized.originalBytes)} para ${formatBytes(optimized.finalBytes)}.` : 'Imagem enviada.');
      return uploaded.url;
    } catch (error) {
      showToast(errorText(error, 'Não foi possível enviar a imagem.'), 'error');
      return null;
    }
  }, [showToast]);

  // -------------------------------------------------------------- shortcuts
  const handleShortcut = useCallback((event: KeyboardEvent) => {
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (document.querySelector('[role="dialog"]')) return;
    if (command && key === 's') {
      event.preventDefault();
      openSaveTemplate();
      return;
    }
    if (isTyping(event.target)) return;
    if (command && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) handleRedo(); else handleUndo();
    } else if (command && key === 'y') {
      event.preventDefault();
      handleRedo();
    } else if (selectedBlockId && command && key === 'd') {
      event.preventDefault();
      duplicateBlock(selectedBlockId);
    } else if (selectedBlockId && !command && (event.key === 'Delete' || event.key === 'Backspace')) {
      // Enter or Space on a focused button must keep working; Delete there is not meant for the block.
      if ((event.target as Element | null)?.closest?.('button,a')) return;
      event.preventDefault();
      deleteBlock(selectedBlockId);
    } else if (selectedBlockId && event.key === 'Escape') setSelectedBlockId(null);
  }, [deleteBlock, duplicateBlock, handleRedo, handleUndo, openSaveTemplate, selectedBlockId]);

  useEffect(() => {
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [handleShortcut]);

  useEffect(() => {
    if (saveStatus === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus]);

  // --------------------------------------------------------------- leaving
  const goHome = async () => {
    try {
      await saveNow();
      onNavigate('inicio', 'none');
    } catch {
      showToast('Não foi possível salvar na nuvem. Verifique a conexão antes de sair do editor.', 'error');
    }
  };
  const signOut = async () => {
    try {
      await saveNow();
    } catch (error) {
      throw new Error(`Não foi possível salvar o rascunho antes de sair. ${errorText(error, 'Confira a conexão.')}`);
    }
    await onSignOut();
  };

  const openDialog = (next: Dialog) => {
    canvasRef.current?.commitInlineEdit();
    setPropertiesOpen(false);
    setDialog(next);
  };

  const fixIssue = (issue: ChecklistIssue) => {
    setDialog(null);
    setSelectedBlockId(issue.blockId || null);
    setPropertiesOpen(true);
  };

  const exportData = useMemo<EmailData>(() => ({ ...emailData, documentId, contentSource: 'blocks' }), [emailData, documentId]);
  const previewHtml = useMemo(() => (dialog === 'preview' ? compileTransportHtml(exportData, blocks) : ''), [dialog, exportData, blocks]);
  const selectedBlock = blocks.find((block) => block.id === selectedBlockId) || null;
  const editedTemplate = templates.find((item) => item.id === editingTemplateId);

  if (loadState !== 'ready') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center text-slate-600">
        {loadState === 'loading' ? (
          <>
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
            <p className="text-sm font-medium">Abrindo seu e-mail…</p>
          </>
        ) : (
          <>
            <p className="text-sm font-bold text-slate-800">Não foi possível carregar o seu rascunho.</p>
            <p className="max-w-md text-xs">Ele continua guardado na nuvem. Confira a conexão e tente de novo.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setLoadAttempt((count) => count + 1)} className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"><RefreshCw className="w-3.5 h-3.5" /> Tentar novamente</button>
              <button type="button" onClick={() => openDocument(createDocumentId(), [], blankData(dataRef.current), null, true)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold cursor-pointer">Começar outro e-mail</button>
              <button type="button" onClick={() => onNavigate('inicio', 'none')} className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer">Voltar ao início</button>
            </div>
          </>
        )}
      </div>
    );
  }

  const palette = { savedBlocks, savedBlocksError, onDeleteSaved: (saved: SavedBlock) => { void removeSaved(saved); } };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-100 font-sans">
      {toast && <Toast key={toast.id} message={toast.message} kind={toast.kind} onClose={closeToast} />}

      <EditorTopBar
        subject={emailData.subject === 'E-mail sem assunto' ? '' : emailData.subject || ''}
        onSubjectChange={(subject) => changeData({ subject })}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        device={device}
        onDeviceChange={setDevice}
        saveStatus={saveStatus}
        lastSavedTime={lastSavedTime}
        onNavigateHome={() => { void goHome(); }}
        onNew={() => openDialog('new')}
        onImport={() => openDialog('import')}
        onExport={() => openDialog('export')}
        onSaveTemplate={openSaveTemplate}
        onOpenLibrary={() => { openDialog('library'); void refreshLibrary(); }}
        onOpenBrandKit={() => openDialog('brand-kit')}
        onSignOut={signOut}
      />

      <div className="relative flex w-full flex-grow overflow-hidden">
        <aside aria-label="Blocos" className="hidden h-full w-64 shrink-0 md:block xl:w-72">
          <BlocksSidebar
            blocks={blocks}
            selectedBlockId={selectedBlockId}
            onSelect={setSelectedBlockId}
            onMove={moveBlock}
            onDropPayload={handleDropPayload}
            onDuplicate={duplicateBlock}
            onDelete={deleteBlock}
            onAdd={(type) => addBlock(type)}
            onAddSaved={(saved) => addSaved(saved)}
            {...palette}
          />
        </aside>

        <main className="relative flex h-full min-w-0 flex-grow flex-col overflow-hidden">
          <PreviewCanvas
            ref={canvasRef}
            blocks={blocks}
            emailData={emailData}
            selectedBlockId={selectedBlockId}
            onSelect={setSelectedBlockId}
            onInlineEdit={handleInlineEdit}
            device={device}
            onMove={moveBlock}
            onDuplicate={duplicateBlock}
            onDelete={deleteBlock}
            onDropPayload={handleDropPayload}
            onRequestAdd={setInsertAt}
            onExpand={() => openDialog('preview')}
            onShortcut={handleShortcut}
            onOpenProperties={() => setPropertiesOpen(true)}
            emptyState={(
              <div className="mx-auto max-w-3xl rounded-2xl bg-white p-5 shadow-sm sm:p-7">
                <h2 className="text-lg font-bold text-slate-900">Comece por um modelo ou arraste um bloco</h2>
                <p className="mb-5 mt-1 text-xs text-slate-600">
                  Tudo pode ser trocado depois. Já tem um e-mail pronto? <button type="button" onClick={() => openDialog('import')} className="font-semibold text-indigo-700 underline cursor-pointer">Importe o HTML</button>.
                </p>
                <StarterGrid kit={brandKit} onPick={fillWithStarter} />
              </div>
            )}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center gap-2 lg:hidden">
            <button type="button" onClick={() => setInsertAt(selectedBlock ? blocks.indexOf(selectedBlock) + 1 : blocks.length)} className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg md:hidden"><Plus className="w-4 h-4" /> Bloco</button>
            <button type="button" onClick={() => setPropertiesOpen(true)} className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-lg"><SlidersHorizontal className="w-4 h-4" /> {selectedBlock ? 'Editar bloco' : 'Assunto e cores'}</button>
          </div>
        </main>

        {propertiesOpen && <button type="button" aria-label="Fechar painel" onClick={() => setPropertiesOpen(false)} className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" />}
        <aside aria-label="Propriedades" className={`${propertiesOpen ? 'fixed inset-y-0 right-0 z-40 w-[min(92vw,22rem)] shadow-2xl' : 'hidden'} h-full shrink-0 lg:static lg:z-auto lg:block lg:w-80 lg:shadow-none xl:w-88`}>
          {selectedBlock ? (
            <PropertiesPanel
              key={selectedBlock.id}
              block={selectedBlock}
              emailData={emailData}
              onChange={(props, field) => updateBlock(selectedBlock.id, props, field)}
              onUploadImage={hostImage}
              onDuplicate={() => duplicateBlock(selectedBlock.id)}
              onDelete={() => { setPropertiesOpen(false); deleteBlock(selectedBlock.id); }}
              onClose={() => { setPropertiesOpen(false); setSelectedBlockId(null); }}
              onSaveAsReusable={() => setBlockToSave(selectedBlock)}
              onConvertHtml={() => convertHtmlBlock(selectedBlock)}
            />
          ) : (
            <EmailSettingsPanel data={emailData} onChange={changeData} onOpenBrandKit={() => openDialog('brand-kit')} onClose={() => setPropertiesOpen(false)} />
          )}
        </aside>
      </div>

      <BlockSelectorModal isOpen={insertAt !== null} onClose={() => setInsertAt(null)} onAdd={(type) => addBlock(type, insertAt ?? undefined)} onAddSaved={(saved) => addSaved(saved, insertAt ?? undefined)} {...palette} />
      <StarterModal isOpen={dialog === 'new'} onClose={closeDialog} kit={brandKit} onPick={(starter) => { void startNew(starter); }} onBlank={() => { void startNew(null); }} />
      <BrandKitModal isOpen={dialog === 'brand-kit'} kit={brandKit} isLoading={brandKitLoading} loadError={brandKitError} onClose={closeDialog} onSave={storeBrandKit} onUploadImage={hostImage} />
      <SaveBlockModal isOpen={blockToSave !== null} defaultName={blockToSave ? `${BLOCK_NAMES[blockToSave.type]} salvo` : ''} onClose={() => setBlockToSave(null)} onSave={saveReusable} />
      <SaveTemplateModal isOpen={dialog === 'save-template'} initialName={editedTemplate?.name || ''} initialDescription={editedTemplate?.description || ''} onClose={closeDialog} onSubmit={publishTemplate} />
      <Suspense fallback={null}>
        {dialog === 'preview' && <PreviewModal isOpen onClose={closeDialog} html={previewHtml} device={device} />}
        {dialog === 'export' && <ExportModal onClose={closeDialog} blocks={blocks} emailData={exportData} onFixIssue={fixIssue} onShowToast={showToast} />}
        {dialog === 'import' && <ImportModal onClose={closeDialog} onImport={handleImport} replacesContent={blocks.length > 0} />}
        {dialog === 'library' && (
          <TemplateManagerModal
            isOpen
            templates={templates}
            currentUserId={libraryContext?.userId || ''}
            isAdmin={libraryContext?.isAdmin === true}
            isLoading={libraryLoading}
            loadError={libraryError}
            onRetry={() => { void refreshLibrary(); }}
            onClose={closeDialog}
            onUse={(template) => { void openTemplate(template, false); }}
            onEdit={(template) => { void openTemplate(template, true); }}
            onDelete={(id) => { void removeTemplate(id); }}
            onRestoreVersion={(templateId, versionId) => { void restoreVersion(templateId, versionId); }}
          />
        )}
      </Suspense>
    </div>
  );
};
