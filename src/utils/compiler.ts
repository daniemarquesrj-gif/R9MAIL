import type { EmailBlock, EmailData } from '../types';
import { getRenderSettings, renderBlock, type RenderSettings } from './blockRenderer';
import { emailDocument } from './emailCompiler';

/** Editing helpers of the canvas. None of this is ever exported. */
const CANVAS_CSS = (settings: RenderSettings) => `<style>
html,body{overflow:hidden;}
[data-inline-edit]:empty::before{content:attr(data-placeholder);opacity:.45;font-style:italic;}
[data-inline-edit] a:not([style*="color"]){color:${settings.linkColor};}
[data-inline-edit] p{margin:0 0 1em 0;}
[data-inline-edit] ul,[data-inline-edit] ol{margin:0 0 1em 0;padding:0 0 0 24px;}
[data-inline-edit] > p:last-child,[data-inline-edit] > ul:last-child,[data-inline-edit] > ol:last-child{margin-bottom:0;}
</style>
`;

/** HTML of one block as shown in the canvas. */
export function generateSingleBlockHtml(block: EmailBlock, data?: Partial<EmailData>): string {
  return renderBlock(block, { mode: 'canvas', markers: true, settings: getRenderSettings(data) });
}

/** Document shown in the canvas: same markup as the export, plus editing helpers. */
export function compileBlocksToHtml(blocks: EmailBlock[], data?: Partial<EmailData>): string {
  return emailDocument(Array.isArray(blocks) ? blocks : [], data, { mode: 'canvas', markers: true }, CANVAS_CSS(getRenderSettings(data)));
}
