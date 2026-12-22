import type { LucideIcon } from 'lucide-react';
import {
  AlignLeft, Code2, Columns3, Heading1, Heading2, Image as ImageIcon, Minus, MousePointerClick,
  PanelBottom, PanelTop, Share2, StretchVertical, Ticket,
} from 'lucide-react';
import type { BlockType } from '../types';
import { BLOCK_NAMES } from './blockNames';

export type BlockCategory = 'content' | 'action' | 'layout';

export interface BlockCatalogItem {
  type: BlockType;
  name: string;
  description: string;
  icon: LucideIcon;
  category: BlockCategory;
}

export const BLOCK_CATEGORIES: Array<{ id: BlockCategory; label: string }> = [
  { id: 'content', label: 'Conteúdo' },
  { id: 'action', label: 'Ação' },
  { id: 'layout', label: 'Estrutura' },
];

const item = (type: BlockType, category: BlockCategory, icon: LucideIcon, description: string): BlockCatalogItem =>
  ({ type, category, icon, description, name: BLOCK_NAMES[type] });

/** Blocks that can be added. */
export const BLOCK_CATALOG: BlockCatalogItem[] = [
  item('header_text', 'content', PanelTop, 'Faixa colorida com título e subtítulo'),
  item('title', 'content', Heading1, 'Destaque de uma seção'),
  item('subtitle', 'content', Heading2, 'Apoio ao título'),
  item('text', 'content', AlignLeft, 'Parágrafos, listas e links'),
  item('image', 'content', ImageIcon, 'Foto, banner ou logo'),
  item('columns', 'content', Columns3, '2 a 4 itens lado a lado'),
  item('button', 'action', MousePointerClick, 'Leva a pessoa para um link'),
  item('coupon', 'action', Ticket, 'Código promocional em destaque'),
  item('social', 'layout', Share2, 'Links dos perfis da empresa'),
  item('divider', 'layout', Minus, 'Separa duas partes'),
  item('spacer', 'layout', StretchVertical, 'Respiro entre blocos'),
  item('footer', 'layout', PanelBottom, 'Quem envia e como sair da lista'),
  item('html', 'layout', Code2, 'Código próprio, sem conversão'),
];

const EXTRA_ICONS: Partial<Record<BlockType, LucideIcon>> = { header: PanelTop, header_image: ImageIcon };

export function blockIcon(type: BlockType): LucideIcon {
  return BLOCK_CATALOG.find((entry) => entry.type === type)?.icon || EXTRA_ICONS[type] || AlignLeft;
}
