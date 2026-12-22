import React from 'react';
import { Paintbrush, Settings, X } from 'lucide-react';
import type { EmailData } from '../../types';
import { getRenderSettings, MAX_CONTENT_WIDTH, MIN_CONTENT_WIDTH } from '../../utils/blockRenderer';
import { ColorField, NumberField, Section, TextField } from './properties/fields';

interface EmailSettingsPanelProps {
  data: EmailData;
  onChange: (patch: Partial<EmailData>) => void;
  onOpenBrandKit: () => void;
  onClose?: () => void;
}

/** What belongs to the whole e-mail; shown when no block is selected. */
export const EmailSettingsPanel: React.FC<EmailSettingsPanelProps> = ({ data, onChange, onOpenBrandKit, onClose }) => {
  const settings = getRenderSettings(data);
  const preheader = data.preheader || '';
  const subject = data.subject === 'E-mail sem assunto' ? '' : data.subject || '';
  return (
    <div className="w-full h-full flex flex-col bg-white border-l border-slate-200 overflow-hidden">
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 shrink-0 flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Settings className="w-4 h-4 text-indigo-600" /> Configurações do e-mail</h3>
          <p className="text-[11px] text-slate-500 mt-1">Clique em um bloco para editar o conteúdo dele.</p>
        </div>
        {onClose && <button type="button" onClick={onClose} aria-label="Fechar painel" className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>}
      </div>
      <div className="flex-grow overflow-y-auto min-h-0">
        <Section title="Caixa de entrada">
          <div aria-hidden="true" className="rounded-lg border border-slate-200 p-2.5 flex gap-2.5 items-start bg-white">
            <span className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center shrink-0">R9</span>
            <span className="min-w-0">
              <span className="block truncate font-bold text-slate-900">{subject || 'Assunto do e-mail'}</span>
              <span className="block truncate text-slate-500">{preheader || 'Texto de pré-visualização'}</span>
            </span>
          </div>
          <TextField label="Assunto" value={subject} onChange={(value) => onChange({ subject: value })} maxLength={200} placeholder="Ex.: Sua matrícula com 30% de desconto" hint={`${subject.length} caracteres. No celular aparecem cerca de 40; comece pelo mais importante.`} />
          <TextField label="Texto de pré-visualização" multiline={3} value={preheader} onChange={(value) => onChange({ preheader: value.replace(/\n/g, ' ') })} maxLength={250} placeholder="Ex.: Só até sexta. Garanta sua vaga." hint={`${preheader.length}/110. Aparece ao lado do assunto. Complete o assunto em vez de repeti-lo.`} />
        </Section>
        <Section title="Aparência geral">
          <ColorField label="Fundo da página" value={data.bodyBgColor} fallback={settings.bodyBgColor} clearable onChange={(bodyBgColor) => onChange({ bodyBgColor })} />
          <ColorField label="Fundo do conteúdo" value={data.contentBgColor} fallback={settings.contentBgColor} clearable onChange={(contentBgColor) => onChange({ contentBgColor })} />
          <ColorField label="Cor dos links no texto" value={data.linkColor} fallback={settings.linkColor} clearable onChange={(linkColor) => onChange({ linkColor })} />
          <NumberField label="Largura do conteúdo" min={MIN_CONTENT_WIDTH} max={MAX_CONTENT_WIDTH} value={settings.contentWidth} onChange={(contentWidthPx) => onChange({ contentWidthPx })} hint="600 px é o padrão que cabe em todos os programas de e-mail." />
          <div className="space-y-1.5">
            <button type="button" onClick={onOpenBrandKit} className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg flex items-center justify-center gap-2 border border-indigo-200 cursor-pointer"><Paintbrush className="w-3.5 h-3.5" /> Kit da marca</button>
            <p className="text-[11px] text-slate-500">Cores, fonte, logo e redes usadas nos blocos novos.</p>
          </div>
        </Section>
      </div>
    </div>
  );
};
