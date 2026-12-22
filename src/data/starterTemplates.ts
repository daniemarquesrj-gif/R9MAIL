import type { BlockType, EmailBlock, EmailData } from '../types';
import { generateBlockId } from '../utils/blockNormalizer';
import { createDefaultBlock, type BrandKit } from '../utils/brandKit';

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  build: (kit: BrandKit) => { blocks: EmailBlock[]; data: Partial<EmailData> };
}

type Piece = [BlockType, Partial<EmailBlock>?];

/** Every starter is made of default blocks, so it already uses the brand kit. */
function compose(kit: BrandKit, pieces: Piece[]): EmailBlock[] {
  return pieces.map(([type, props]) => ({ ...createDefaultBlock(type, generateBlockId(), kit), ...props }));
}

/*
 * Links are left empty on purpose: the review before exporting points out each one,
 * while an example address could be sent by mistake.
 */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'matricula',
    name: 'Matrícula',
    description: 'Chamada para inscrição com benefícios e botão',
    build: (kit) => ({
      data: { subject: '{{nome}}, sua matrícula começa aqui', preheader: 'Garanta sua vaga com condições especiais.' },
      blocks: compose(kit, [
        ['header_text', { headerTitle: 'Sua matrícula começa aqui', headerSubtitle: 'Condições especiais para estudar com a gente' }],
        ['title', { text: 'Olá, {{nome}}!' }],
        ['text', { text: 'As inscrições estão abertas e ainda dá tempo de começar neste semestre. Veja o que você encontra:<ul><li>Cursos presenciais e a distância</li><li>Horários para quem trabalha</li><li>Diploma reconhecido pelo MEC</li></ul>' }],
        ['button', { buttonLabel: 'Quero me matricular' }],
        ['divider'],
        ['text', { text: 'Ficou com dúvida? Responda este e-mail que a nossa equipe ajuda você.', alignment: 'center' }],
        ['social'],
        ['footer'],
      ]),
    }),
  },
  {
    id: 'promocao',
    name: 'Promoção com cupom',
    description: 'Oferta com prazo, cupom e botão de largura total',
    build: (kit) => ({
      data: { subject: 'Só até sexta: 30% de desconto', preheader: 'Use o cupom antes que acabe.' },
      blocks: compose(kit, [
        ['header_text', { headerTitle: '30% de desconto', headerSubtitle: 'Só até sexta-feira', fontSizePx: 36 }],
        ['text', { text: 'Olá, {{nome}}! Separamos uma condição especial para você. Use o cupom abaixo ao finalizar:', alignment: 'center' }],
        ['coupon', { couponCode: 'PROMO30', couponDiscount: '30% de desconto', couponExpiry: 'Válido até sexta-feira' }],
        ['button', { buttonLabel: 'Aproveitar agora', buttonWidth: 'full' }],
        ['text', { text: 'Não acumula com outras promoções.', alignment: 'center', fontSizePx: 12, textColor: '#64748b' }],
        ['footer'],
      ]),
    }),
  },
  {
    id: 'newsletter',
    name: 'Newsletter',
    description: 'Notícia principal e dois destaques lado a lado',
    build: (kit) => ({
      data: { subject: 'As novidades deste mês', preheader: 'O que aconteceu por aqui e o que vem pela frente.' },
      blocks: compose(kit, [
        ['header_text', { headerTitle: 'Novidades do mês', headerSubtitle: 'O que aconteceu e o que vem pela frente' }],
        ['title', { text: 'Título da notícia principal' }],
        ['text', { text: 'Olá, {{nome}}! Conte aqui a notícia mais importante em duas ou três frases. Quem quiser saber mais clica no botão.' }],
        ['button', { buttonLabel: 'Ler a notícia completa', alignment: 'left' }],
        ['divider'],
        ['columns', {
          alignment: 'left',
          columns: [
            { text: '<b>Destaque 1</b><br/>Um resumo curto do assunto.', buttonLabel: 'Saiba mais', buttonUrl: '' },
            { text: '<b>Destaque 2</b><br/>Um resumo curto do assunto.', buttonLabel: 'Saiba mais', buttonUrl: '' },
          ],
        }],
        ['social'],
        ['footer'],
      ]),
    }),
  },
  {
    id: 'evento',
    name: 'Convite para evento',
    description: 'Data, horário, local e confirmação de presença',
    build: (kit) => ({
      data: { subject: 'Você está convidado(a), {{nome}}', preheader: 'Reserve a data e confirme sua presença.' },
      blocks: compose(kit, [
        ['header_text', { headerTitle: 'Você está convidado(a)', headerSubtitle: 'Nome do evento' }],
        ['text', { text: 'Olá, {{nome}}! Preparamos um encontro especial e queremos ver você lá.' }],
        ['columns', {
          alignment: 'center',
          columns: [
            { text: '<b>Data</b><br/>10 de março' },
            { text: '<b>Horário</b><br/>19h às 21h' },
            { text: '<b>Local</b><br/>Auditório da unidade' },
          ],
        }],
        ['button', { buttonLabel: 'Confirmar presença' }],
        ['footer'],
      ]),
    }),
  },
  {
    id: 'boas-vindas',
    name: 'Boas-vindas',
    description: 'Primeiro contato com os próximos passos',
    build: (kit) => ({
      data: { subject: 'Boas-vindas, {{nome}}!', preheader: 'Veja por onde começar.' },
      blocks: compose(kit, [
        ['header_text', { headerTitle: 'Boas-vindas!', headerSubtitle: 'É muito bom ter você aqui' }],
        ['text', { text: 'Olá, {{nome}}! Para começar bem, siga estes passos:<ol><li>Acesse o portal com o seu e-mail</li><li>Complete o seu cadastro</li><li>Confira o calendário</li></ol>' }],
        ['button', { buttonLabel: 'Acessar o portal' }],
        ['social'],
        ['footer'],
      ]),
    }),
  },
  {
    id: 'comunicado',
    name: 'Comunicado simples',
    description: 'Aviso direto, sem banner',
    build: (kit) => ({
      data: { subject: 'Comunicado importante', preheader: 'Leia as informações com atenção.' },
      blocks: compose(kit, [
        ['title', { text: 'Comunicado importante', fontSizePx: 24 }],
        ['text', { text: 'Olá, {{nome}}.<br/><br/>Escreva aqui o aviso em frases curtas. Diga o que muda, a partir de quando e o que a pessoa precisa fazer.<br/><br/>Atenciosamente,<br/>Equipe' }],
        ['footer'],
      ]),
    }),
  },
];
