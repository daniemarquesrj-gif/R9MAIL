import type { BlockType } from '../types';

/** One name per block type, used everywhere the user reads it. */
export const BLOCK_NAMES: Record<BlockType, string> = {
  header: 'Cabeçalho',
  header_text: 'Cabeçalho',
  header_image: 'Imagem do cabeçalho',
  title: 'Título',
  subtitle: 'Subtítulo',
  text: 'Texto',
  button: 'Botão',
  image: 'Imagem',
  coupon: 'Cupom',
  divider: 'Linha divisória',
  spacer: 'Espaço',
  social: 'Redes sociais',
  footer: 'Rodapé',
  columns: 'Colunas',
  html: 'HTML livre',
};
