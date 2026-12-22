import React from 'react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Blocks, Bold, BookmarkPlus, Copy, Italic, Strikethrough, Trash2, Underline, X,
} from 'lucide-react';
import { blockIcon } from '../../data/blockCatalog';
import { BLOCK_NAMES } from '../../data/blockNames';
import type { EmailBlock, EmailData } from '../../types';
import {
  DEFAULT_FONT, DEFAULT_FONT_SIZE, getBlockPadding, getRenderSettings, SOCIAL_NETWORKS,
} from '../../utils/blockRenderer';
import { contrastRatio } from '../../utils/color';
import { ColumnsEditor } from './ColumnsEditor';
import { ImageField, type ImageUploader } from './properties/ImageField';
import { RichField } from './properties/RichField';
import {
  ColorField, Field, FONT_FAMILIES, inputClass, NumberField, Section, Segmented, TextField, Toggle, UrlField,
} from './properties/fields';

/** `field` tells the undo history what is being edited when the property name is not specific enough. */
export type BlockChange = (props: Partial<EmailBlock>, field?: string) => void;

interface PropertiesPanelProps {
  block: EmailBlock;
  emailData: EmailData;
  onChange: BlockChange;
  onUploadImage: ImageUploader;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
  onSaveAsReusable: () => void;
  /** Replaces an HTML block with editable blocks. */
  onConvertHtml: () => void;
}

const icon = 'w-3.5 h-3.5';
const ALIGNMENTS = [
  { value: 'left' as const, label: 'Esquerda', icon: <AlignLeft className={icon} /> },
  { value: 'center' as const, label: 'Centro', icon: <AlignCenter className={icon} /> },
  { value: 'right' as const, label: 'Direita', icon: <AlignRight className={icon} /> },
];
const TEXT_ALIGNMENTS = [...ALIGNMENTS, { value: 'justify' as const, label: 'Justificado', icon: <AlignJustify className={icon} /> }];

const SOCIAL_PLACEHOLDERS: Record<string, string> = {
  instagramUrl: 'instagram.com/suaempresa',
  whatsappUrl: 'wa.me/5521999999999',
  facebookUrl: 'facebook.com/suaempresa',
  linkedinUrl: 'linkedin.com/company/suaempresa',
  youtubeUrl: 'youtube.com/@suaempresa',
  tiktokUrl: 'tiktok.com/@suaempresa',
  twitterUrl: 'x.com/suaempresa',
  websiteUrl: 'www.suaempresa.com.br',
};

const HAS_TYPOGRAPHY = new Set<EmailBlock['type']>(['header', 'header_text', 'title', 'subtitle', 'text', 'button', 'footer']);

const ContrastWarning: React.FC<{ text: string; background: string }> = ({ text, background }) => {
  const ratio = contrastRatio(text, background);
  return ratio !== null && ratio < 3
    ? <p className="text-[11px] text-amber-700">Pouco contraste ({ratio.toFixed(1)}:1): o texto pode ficar difícil de ler.</p>
    : null;
};

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  block, emailData, onChange, onUploadImage, onDuplicate, onDelete, onClose, onSaveAsReusable, onConvertHtml,
}) => {
  const Icon = blockIcon(block.type);
  const settings = getRenderSettings(emailData);
  const isHeader = block.type === 'header' || block.type === 'header_text';
  const isImage = block.type === 'image' || block.type === 'header_image';
  const cardBg = block.bgColor || settings.contentBgColor;
  const padding = getBlockPadding(block);

  // ---------------------------------------------------------------- content
  const content = () => {
    switch (block.type) {
      case 'header':
      case 'header_text':
        return (
          <>
            <RichField key="title" variant="heading" label="Título" value={block.headerTitle || ''} onChange={(headerTitle) => onChange({ headerTitle })} placeholder="Título do cabeçalho" />
            <RichField key="subtitle" variant="heading" minHeight="48px" label="Subtítulo (opcional)" value={block.headerSubtitle || ''} onChange={(headerSubtitle) => onChange({ headerSubtitle })} placeholder="Frase de apoio" />
          </>
        );
      case 'title':
      case 'subtitle':
        return <RichField variant="heading" label="Texto" value={block.text || ''} onChange={(text) => onChange({ text })} placeholder={`Escreva o ${BLOCK_NAMES[block.type].toLowerCase()}`} />;
      case 'text':
        return <RichField label="Texto" minHeight="150px" value={block.text || ''} onChange={(text) => onChange({ text })} placeholder="Escreva o texto" hint="Ao colar, a formatação de origem é removida para o e-mail não quebrar." />;
      case 'button':
        return (
          <>
            <RichField variant="label" minHeight="38px" label="Texto do botão" value={block.buttonLabel || ''} onChange={(buttonLabel) => onChange({ buttonLabel })} placeholder="Ex.: Quero me matricular" />
            <UrlField label="Link do botão" required variables value={block.buttonUrl || ''} onChange={(buttonUrl) => onChange({ buttonUrl })} hint="Para onde o clique leva. Também aceita e-mail e tel:." />
          </>
        );
      case 'image':
      case 'header_image':
        return (
          <>
            <ImageField value={block.imageUrl || ''} onChange={(imageUrl) => onChange({ imageUrl })} onUpload={onUploadImage} />
            <TextField label="Descrição da imagem" value={block.imageAlt || ''} onChange={(imageAlt) => onChange({ imageAlt })} placeholder="O que aparece na imagem" hint="Aparece enquanto a imagem está bloqueada e é lida por leitores de tela." />
            <UrlField label="Link ao clicar (opcional)" variables value={block.imageLink || ''} onChange={(imageLink) => onChange({ imageLink })} />
            <TextField label="Legenda (opcional)" value={block.imageCaption || ''} onChange={(imageCaption) => onChange({ imageCaption })} />
          </>
        );
      case 'coupon':
        return (
          <>
            <TextField label="Código" className="font-mono font-bold uppercase tracking-wider" value={block.couponCode || ''} onChange={(value) => onChange({ couponCode: value.includes('{{') ? value : value.toUpperCase() })} placeholder="PROMO30" hint="Use {{var1}} para um código diferente por contato." />
            <TextField label="Descrição do desconto" value={block.couponDiscount || ''} onChange={(couponDiscount) => onChange({ couponDiscount })} placeholder="30% de desconto" />
            <TextField label="Título (opcional)" value={block.couponTitle || ''} onChange={(couponTitle) => onChange({ couponTitle })} placeholder="Presente para você" />
            <TextField label="Validade (opcional)" value={block.couponExpiry || ''} onChange={(couponExpiry) => onChange({ couponExpiry })} placeholder="Válido até 30/12" />
          </>
        );
      case 'divider':
        return (
          <>
            <Segmented label="Estilo da linha" value={block.dividerStyle || 'solid'} options={[{ value: 'solid', label: 'Contínua' }, { value: 'dashed', label: 'Tracejada' }, { value: 'dotted', label: 'Pontilhada' }]} onChange={(dividerStyle) => onChange({ dividerStyle })} />
            <NumberField label="Espessura" min={1} max={20} value={block.dividerHeight ?? 1} onChange={(dividerHeight) => onChange({ dividerHeight })} />
            <ColorField label="Cor da linha" value={block.dividerColor} fallback="#e2e8f0" onChange={(dividerColor) => onChange({ dividerColor })} />
          </>
        );
      case 'spacer':
        return <NumberField label="Altura" min={4} max={200} value={block.spacerHeight ?? 24} onChange={(spacerHeight) => onChange({ spacerHeight })} />;
      case 'social':
        return (
          <>
            <p className="text-[11px] text-slate-500">Só aparecem no e-mail as redes preenchidas.</p>
            {SOCIAL_NETWORKS.map(({ key, label }) => (
              <UrlField key={key} label={label} value={block[key] || ''} placeholder={SOCIAL_PLACEHOLDERS[key]} onChange={(value) => onChange({ [key]: value })} />
            ))}
          </>
        );
      case 'footer':
        return <RichField label="Texto do rodapé" minHeight="100px" value={block.footerText || ''} onChange={(footerText) => onChange({ footerText })} placeholder="Quem envia e como deixar de receber" hint="Diga quem envia, por que a pessoa recebe e como deixar de receber." />;
      case 'columns':
        return <ColumnsEditor block={block} onChange={onChange} onUploadImage={onUploadImage} />;
      case 'html':
        return (
          <>
            <TextField label="Código HTML" multiline={14} className="font-mono !text-[11px] leading-relaxed" value={block.html || ''} onChange={(html) => onChange({ html })} placeholder="<table>…</table>" hint="Vai para o e-mail como está. Scripts, formulários e outros itens que os programas de e-mail bloqueiam são removidos." />
            {block.htmlCss !== undefined && <TextField label="CSS (vai no <head>)" multiline={5} className="font-mono !text-[11px]" value={block.htmlCss} onChange={(htmlCss) => onChange({ htmlCss })} />}
            {block.html && (
              <button type="button" onClick={onConvertHtml} className="w-full py-2 px-3 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold flex items-center justify-center gap-2 cursor-pointer">
                <Blocks className={icon} /> Converter em blocos editáveis
              </button>
            )}
          </>
        );
      default:
        return null;
    }
  };

  // ------------------------------------------------------------- appearance
  const styleToggle = (label: string, key: 'isBold' | 'isItalic' | 'isUnderline' | 'isStrikethrough', glyph: React.ReactNode, fallback = false) => {
    const active = block[key] ?? fallback;
    return (
      <button key={key} type="button" title={label} aria-label={label} aria-pressed={active} onClick={() => onChange({ [key]: !active })} className={`h-8 rounded-md flex items-center justify-center cursor-pointer ${active ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>{glyph}</button>
    );
  };

  const typography = () => {
    const boldByDefault = isHeader || block.type === 'title' || block.type === 'button';
    const isButton = block.type === 'button';
    return (
      <>
        <NumberField label="Tamanho da letra" min={8} max={72} value={block.fontSizePx ?? DEFAULT_FONT_SIZE[block.type]} onChange={(fontSizePx) => onChange({ fontSizePx })} />
        {isHeader && <NumberField label="Tamanho do subtítulo" min={8} max={72} value={block.headerSubtitleSizePx ?? 16} onChange={(headerSubtitleSizePx) => onChange({ headerSubtitleSizePx })} />}
        <Segmented label="Alinhamento" value={block.alignment || (isHeader || isButton || block.type === 'footer' ? 'center' : 'left')} options={isButton ? ALIGNMENTS : TEXT_ALIGNMENTS} onChange={(alignment) => onChange({ alignment })} />
        <div className="space-y-1.5" role="group" aria-label="Estilo do bloco inteiro">
          <span className="block font-semibold text-slate-700">Estilo do bloco inteiro</span>
          <div className={`grid gap-1 bg-slate-100 p-1 rounded-lg ${isButton ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {styleToggle('Negrito', 'isBold', <Bold className={icon} />, boldByDefault)}
            {styleToggle('Itálico', 'isItalic', <Italic className={icon} />)}
            {!isButton && styleToggle('Sublinhado', 'isUnderline', <Underline className={icon} />)}
            {!isButton && styleToggle('Tachado', 'isStrikethrough', <Strikethrough className={icon} />)}
          </div>
        </div>
        <Field label="Fonte">
          <select aria-label="Fonte" value={block.fontFamily || DEFAULT_FONT} onChange={(e) => onChange({ fontFamily: e.target.value })} className={inputClass}>
            {!FONT_FAMILIES.some((font) => font.value === (block.fontFamily || DEFAULT_FONT)) && <option value={block.fontFamily}>{block.fontFamily}</option>}
            {FONT_FAMILIES.map((font) => <option key={font.value} value={font.value}>{font.label}</option>)}
          </select>
        </Field>
        {!isButton && !isHeader && (
          <Field label="Espaço entre linhas">
            <select aria-label="Espaço entre linhas" value={block.lineHeight || ''} onChange={(e) => onChange({ lineHeight: e.target.value || '1.5' })} className={inputClass}>
              {!['1.2', '1.4', '1.5', '1.6', '1.8', '2'].includes(block.lineHeight || '') && <option value={block.lineHeight || ''}>{block.lineHeight || 'Padrão'}</option>}
              {[['1.2', 'Compacto (1,2)'], ['1.4', 'Justo (1,4)'], ['1.5', 'Normal (1,5)'], ['1.6', 'Confortável (1,6)'], ['1.8', 'Aberto (1,8)'], ['2', 'Duplo (2)']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
        )}
        <Segmented label="Maiúsculas" value={block.textTransform || 'none'} options={[{ value: 'none', label: 'Normal' }, { value: 'uppercase', label: 'TUDO' }, { value: 'capitalize', label: 'Iniciais' }]} onChange={(textTransform) => onChange({ textTransform })} />
      </>
    );
  };

  const buttonShape = (defaults: { radius: number; padY: number; padX: number }) => (
    <>
      <NumberField label="Cantos arredondados" min={0} max={60} value={block.buttonRadius ?? defaults.radius} onChange={(buttonRadius) => onChange({ buttonRadius })} hint="O Outlook clássico do Windows sempre mostra cantos retos." />
      <NumberField label="Altura interna" min={4} max={40} value={block.buttonPaddingY ?? defaults.padY} onChange={(buttonPaddingY) => onChange({ buttonPaddingY })} />
      <NumberField label="Largura interna" min={8} max={100} value={block.buttonPaddingX ?? defaults.padX} onChange={(buttonPaddingX) => onChange({ buttonPaddingX })} />
      <NumberField label="Borda" min={0} max={8} value={block.buttonBorderWidth ?? 0} onChange={(buttonBorderWidth) => onChange({ buttonBorderWidth })} />
      {Boolean(block.buttonBorderWidth) && <ColorField label="Cor da borda" clearable value={block.buttonBorderColor} fallback={block.buttonBgColor || '#4f46e5'} onChange={(buttonBorderColor) => onChange({ buttonBorderColor })} />}
    </>
  );

  const appearance = () => {
    if (isHeader) {
      return (
        <>
          <ColorField label="Cor de fundo" value={block.headerBgColor || block.bgColor} fallback="#003bb3" onChange={(headerBgColor) => onChange({ headerBgColor })} />
          <ColorField label="Cor do título" value={block.headerTextColor} fallback="#ffffff" onChange={(headerTextColor) => onChange({ headerTextColor })} />
          <ColorField label="Cor do subtítulo" value={block.headerSubtitleColor} fallback={block.headerTextColor || '#ffffff'} onChange={(headerSubtitleColor) => onChange({ headerSubtitleColor })} />
          <ContrastWarning text={block.headerTextColor || '#ffffff'} background={block.headerBgColor || block.bgColor || '#003bb3'} />
          {typography()}
        </>
      );
    }
    if (block.type === 'button') {
      return (
        <>
          <ColorField label="Cor do botão" value={block.buttonBgColor} fallback="#4f46e5" onChange={(buttonBgColor) => onChange({ buttonBgColor })} />
          <ColorField label="Cor do texto" value={block.buttonTextColor} fallback="#ffffff" onChange={(buttonTextColor) => onChange({ buttonTextColor })} />
          <ContrastWarning text={block.buttonTextColor || '#ffffff'} background={block.buttonBgColor || '#4f46e5'} />
          <Segmented label="Largura" value={block.buttonWidth || 'auto'} options={[{ value: 'auto', label: 'Do texto' }, { value: 'full', label: 'Total' }]} onChange={(buttonWidth) => onChange({ buttonWidth })} />
          {buttonShape({ radius: 8, padY: 14, padX: 28 })}
          {typography()}
        </>
      );
    }
    if (block.type === 'footer') {
      return (
        <>
          <ColorField label="Cor de fundo" value={block.footerBgColor || block.bgColor} fallback="#f8fafc" onChange={(footerBgColor) => onChange({ footerBgColor })} />
          <ColorField label="Cor do texto" value={block.footerTextColor} fallback="#64748b" onChange={(footerTextColor) => onChange({ footerTextColor })} />
          <ContrastWarning text={block.footerTextColor || '#64748b'} background={block.footerBgColor || block.bgColor || '#f8fafc'} />
          {typography()}
        </>
      );
    }
    if (HAS_TYPOGRAPHY.has(block.type)) {
      const fallback = block.type === 'title' ? '#1e1b4b' : block.type === 'subtitle' ? '#475569' : '#334155';
      return (
        <>
          <ColorField label="Cor do texto" value={block.textColor} fallback={fallback} onChange={(textColor) => onChange({ textColor })} hint="Para colorir só algumas palavras, selecione-as no texto acima." />
          <ContrastWarning text={block.textColor || fallback} background={cardBg} />
          {typography()}
        </>
      );
    }
    if (isImage) {
      const max = settings.contentWidth - padding.x * 2;
      const width = Math.min(max, block.imageWidthPx ?? max);
      return (
        <>
          <NumberField label="Largura da imagem" min={80} max={max} value={width} onChange={(value) => onChange({ imageWidthPx: value >= max ? undefined : value })} hint={width >= max ? 'Ocupa toda a largura.' : 'A altura acompanha a proporção.'} />
          <Segmented label="Alinhamento" value={block.alignment === 'left' || block.alignment === 'right' ? block.alignment : 'center'} options={ALIGNMENTS} onChange={(alignment) => onChange({ alignment })} />
          <NumberField label="Cantos arredondados" min={0} max={60} value={block.imageRadius ?? 0} onChange={(imageRadius) => onChange({ imageRadius })} />
        </>
      );
    }
    if (block.type === 'coupon') {
      return (
        <>
          <ColorField label="Fundo do cupom" value={block.couponBgColor} fallback="#f0fdf4" onChange={(couponBgColor) => onChange({ couponBgColor })} />
          <ColorField label="Borda e descrição" value={block.couponBorderColor} fallback="#16a34a" onChange={(couponBorderColor) => onChange({ couponBorderColor })} />
          <ColorField label="Cor do código" value={block.textColor} fallback="#0f172a" onChange={(textColor) => onChange({ textColor })} />
          <NumberField label="Tamanho do código" min={12} max={48} value={block.fontSizePx ?? 22} onChange={(fontSizePx) => onChange({ fontSizePx })} />
        </>
      );
    }
    if (block.type === 'social') {
      return (
        <>
          <Segmented label="Estilo" value={block.socialStyle || 'text'} options={[{ value: 'text', label: 'Texto' }, { value: 'pill', label: 'Etiquetas' }]} onChange={(socialStyle) => onChange({ socialStyle })} hint="Em texto, os links aparecem mesmo com imagens bloqueadas." />
          <ColorField label="Cor" value={block.socialColor} fallback="#4f46e5" onChange={(socialColor) => onChange({ socialColor })} />
          <NumberField label="Tamanho da letra" min={8} max={32} value={block.fontSizePx ?? 13} onChange={(fontSizePx) => onChange({ fontSizePx })} />
          <Segmented label="Alinhamento" value={block.alignment === 'left' || block.alignment === 'right' ? block.alignment : 'center'} options={ALIGNMENTS} onChange={(alignment) => onChange({ alignment })} />
        </>
      );
    }
    if (block.type === 'columns') {
      const hasImages = block.columns?.some((cell) => cell.imageUrl);
      return (
        <>
          <Segmented label="Alinhamento" value={block.alignment === 'left' || block.alignment === 'right' ? block.alignment : 'center'} options={ALIGNMENTS} onChange={(alignment) => onChange({ alignment })} />
          <ColorField label="Cor do texto" value={block.textColor} fallback="#334155" onChange={(textColor) => onChange({ textColor })} />
          <NumberField label="Tamanho da letra" min={8} max={40} value={block.fontSizePx ?? 14} onChange={(fontSizePx) => onChange({ fontSizePx })} />
          {hasImages && <NumberField label="Cantos das imagens" min={0} max={60} value={block.imageRadius ?? 0} onChange={(imageRadius) => onChange({ imageRadius })} />}
          <ColorField label="Cor dos botões" value={block.buttonBgColor} fallback="#4f46e5" onChange={(buttonBgColor) => onChange({ buttonBgColor })} />
          <ColorField label="Cor do texto dos botões" value={block.buttonTextColor} fallback="#ffffff" onChange={(buttonTextColor) => onChange({ buttonTextColor })} />
          <NumberField label="Cantos dos botões" min={0} max={60} value={block.buttonRadius ?? 6} onChange={(buttonRadius) => onChange({ buttonRadius })} />
        </>
      );
    }
    return null;
  };

  const look = appearance();
  // These blocks have a background of their own above.
  const ownsBackground = isHeader || block.type === 'footer';
  const action = 'p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer';

  return (
    <div className="w-full h-full flex flex-col bg-white border-l border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0"><Icon className={icon} /></span>
          <span className="truncate">{BLOCK_NAMES[block.type]}</span>
        </h3>
        <div className="flex items-center shrink-0">
          <button type="button" onClick={onSaveAsReusable} className={`${action} hover:text-indigo-600`} title="Salvar em Meus blocos" aria-label="Salvar em Meus blocos"><BookmarkPlus className={icon} /></button>
          <button type="button" onClick={onDuplicate} className={`${action} hover:text-indigo-600`} title="Duplicar (Ctrl+D)" aria-label="Duplicar bloco"><Copy className={icon} /></button>
          <button type="button" onClick={onDelete} className={`${action} hover:text-rose-600`} title="Excluir (Delete)" aria-label="Excluir bloco"><Trash2 className={icon} /></button>
          <button type="button" onClick={onClose} className={action} title="Voltar às configurações do e-mail" aria-label="Fechar propriedades"><X className={icon} /></button>
        </div>
      </div>

      <div className="flex-grow overflow-y-auto min-h-0">
        <Section title="Conteúdo">{content()}</Section>
        {look && <Section title="Aparência">{look}</Section>}
        <Section title="Espaço e visibilidade" defaultOpen={false}>
          {block.type !== 'spacer' && (
            <>
              <NumberField label="Espaço acima" min={0} max={120} value={padding.top} onChange={(paddingTop) => onChange({ paddingTop })} />
              <NumberField label="Espaço abaixo" min={0} max={120} value={padding.bottom} onChange={(paddingBottom) => onChange({ paddingBottom })} />
              <NumberField label="Espaço nas laterais" min={0} max={120} value={padding.x} onChange={(paddingX) => onChange({ paddingX })} />
            </>
          )}
          {!ownsBackground && <ColorField label="Fundo do bloco" clearable value={block.bgColor} fallback={settings.contentBgColor} onChange={(bgColor) => onChange({ bgColor })} />}
          <Toggle label="Esconder no celular" checked={Boolean(block.hideOnMobile)} onChange={(hideOnMobile) => onChange({ hideOnMobile })} hint="Funciona no Gmail, no iPhone e na maioria dos aplicativos." />
        </Section>
      </div>
    </div>
  );
};
