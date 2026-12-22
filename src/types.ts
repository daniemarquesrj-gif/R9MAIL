export type Screen = 'inicio' | 'gerador_pro' | 'biblioteca';

export type TransitionType = 'none' | 'push' | 'push_back';

export type BlockType = 
  | 'header'
  | 'header_text'
  | 'header_image'
  | 'title'
  | 'subtitle'
  | 'text'
  | 'button'
  | 'image'
  | 'coupon'
  | 'divider'
  | 'social'
  | 'footer'
  | 'columns'
  | 'spacer'
  | 'html';

/** Column proportions, left to right. Only two-column blocks can be uneven. */
export type ColumnRatio = 'equal' | '1-2' | '2-1';

/** One cell of a "columns" block: an optional image, text and button, side by side with the others. */
export interface ColumnCell {
  imageUrl?: string;
  imageAlt?: string;
  imageLink?: string;
  /** Smaller than the column (icons, logos); undefined fills the column. */
  imageWidthPx?: number;
  text?: string;
  buttonLabel?: string;
  buttonUrl?: string;
}

export interface EmailBlock {
  id: string;
  type: BlockType;
  
  // Text content
  text?: string;
  
  // Font and typography formatting
  fontSizePx?: number;
  fontSize?: 'sm' | 'md' | 'lg' | 'xl';
  textColor?: string;
  bgColor?: string;
  alignment?: 'left' | 'center' | 'right' | 'justify';
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  isStrikethrough?: boolean;
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  fontFamily?: string;
  lineHeight?: string;

  // Header properties
  headerTitle?: string;
  headerSubtitle?: string;
  headerBgColor?: string;
  headerTextColor?: string;
  headerSubtitleColor?: string;
  headerSubtitleSizePx?: number;

  // Button properties
  buttonLabel?: string;
  buttonUrl?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  buttonWidth?: 'full' | 'auto';
  /** Corner radius; classic Outlook always shows square corners. */
  buttonRadius?: number;
  buttonBorderColor?: string;
  buttonBorderWidth?: number;
  buttonPaddingY?: number;
  buttonPaddingX?: number;

  // Image properties
  imageUrl?: string;
  imageAlt?: string;
  imageLink?: string;
  imageCaption?: string;
  /** Largura visual do cabeçalho de imagem em pixels; limitado pelo container. */
  imageWidthPx?: number;
  imageRadius?: number;

  // Coupon properties
  couponCode?: string;
  couponDiscount?: string;
  couponTitle?: string;
  couponExpiry?: string;
  couponBgColor?: string;
  couponBorderColor?: string;

  // Divider properties
  dividerStyle?: 'solid' | 'dashed' | 'dotted';
  dividerColor?: string;
  dividerHeight?: number;

  // Social properties
  instagramUrl?: string;
  whatsappUrl?: string;
  linkedinUrl?: string;
  facebookUrl?: string;
  websiteUrl?: string;
  youtubeUrl?: string;
  tiktokUrl?: string;
  twitterUrl?: string;
  socialStyle?: 'text' | 'pill';
  socialColor?: string;

  // Footer properties
  footerText?: string;
  footerBgColor?: string;
  footerTextColor?: string;

  // Columns (2 to 4 cells side by side; stacked on mobile)
  columns?: ColumnCell[];
  columnRatio?: ColumnRatio;

  // Spacer
  spacerHeight?: number;

  // Custom HTML: e-mail markup kept as is (used to import a design without converting it)
  html?: string;
  /** Rules of the imported <style> blocks this HTML depends on (media queries included). */
  htmlCss?: string;

  // Layout shared by every block. Undefined = the default of the block type.
  paddingTop?: number;
  paddingBottom?: number;
  paddingX?: number;
  hideOnMobile?: boolean;
}

export type ContentSource = 'blocks' | 'html';

export interface EmailData {
  documentId?: string;
  subject?: string;
  /** Texto exibido ao lado do assunto na caixa de entrada (preheader). */
  preheader?: string;
  contentSource?: ContentSource;
  headerTitle: string;
  greeting: string;
  buttonText: string;
  buttonUrl: string;
  bodyText: string;
  footerText?: string;
  primaryColor: string;
  activeTemplateId: string;
  customCodeHtml?: string;

  // Advanced Layout & Responsive options
  alignment?: 'center' | 'left';
  mobileButtonWidth?: 'full' | 'auto';
  cardBorderRadius?: 'none' | 'soft' | 'modern';
  fontSizeLevel?: 'normal' | 'large_mobile';

  // E-mail wide look, edited when no block is selected
  bodyBgColor?: string;
  contentBgColor?: string;
  linkColor?: string;
  contentWidthPx?: number;
}


export type EditableBlockProperty = Exclude<keyof EmailBlock, 'id' | 'type'>;
