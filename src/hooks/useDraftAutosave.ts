import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EmailBlock, EmailData } from '../types';
import { compileTransportHtml } from '../utils/emailCompiler';
import { saveDraft } from '../utils/templateStore';

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

const RETRY_MS = 10_000;

/** E-mail data as stored: the HTML saved next to the blocks is the one that would be sent. */
export function withCompiledHtml(blocks: EmailBlock[], emailData: EmailData, documentId?: string): EmailData {
  const data: EmailData = { ...emailData, documentId, contentSource: 'blocks' };
  return { ...data, customCodeHtml: compileTransportHtml(data, blocks) };
}

/** What the user can change. The compiled HTML and the document id are derived. */
function signatureOf(blocks: EmailBlock[], emailData: EmailData, sourceTemplateId: string | null): string {
  return JSON.stringify([blocks, { ...emailData, customCodeHtml: undefined, documentId: undefined, contentSource: undefined }, sourceTemplateId]);
}

interface AutosaveOptions {
  blocks: EmailBlock[];
  emailData: EmailData;
  documentId: string;
  sourceTemplateId: string | null;
  enabled: boolean;
  delay?: number;
}

export function useDraftAutosave({ blocks, emailData, documentId, sourceTemplateId, enabled, delay = 700 }: AutosaveOptions) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedTime, setLastSavedTime] = useState('');
  const [attempt, setAttempt] = useState(0);
  const storedRef = useRef<string | null>(null);
  const signature = useMemo(() => signatureOf(blocks, emailData, sourceTemplateId), [blocks, emailData, sourceTemplateId]);

  /** Tells what is already in the cloud, so opening an e-mail doesn't save it again. */
  const markStored = useCallback((storedBlocks: EmailBlock[], storedData: EmailData, templateId: string | null) => {
    storedRef.current = signatureOf(storedBlocks, storedData, templateId);
    setSaveStatus('saved');
  }, []);

  const noteSaved = useCallback(() => {
    setLastSavedTime(`às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (signature === storedRef.current) {
      setSaveStatus('saved');
      return;
    }
    let cancelled = false;
    let retry = 0;
    setSaveStatus('dirty');
    const timer = window.setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await saveDraft(blocks, withCompiledHtml(blocks, emailData, documentId), documentId, sourceTemplateId);
        if (cancelled) return;
        storedRef.current = signature;
        setSaveStatus('saved');
        noteSaved();
      } catch {
        if (cancelled) return;
        setSaveStatus('error');
        // The connection may come back without the user touching anything else.
        retry = window.setTimeout(() => setAttempt((count) => count + 1), RETRY_MS);
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(retry);
    };
    // The signature stands for blocks, emailData and sourceTemplateId.
  }, [signature, documentId, delay, enabled, attempt, noteSaved]); // eslint-disable-line react-hooks/exhaustive-deps

  return { saveStatus, setSaveStatus, lastSavedTime, noteSaved, markStored };
}
