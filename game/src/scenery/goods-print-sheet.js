// The one printed sheet every shelf uses: bold graphic labels in five colourways, price tickets,
// melon and bread skins, and the section header words.

import { HEX } from '../tuning.js';
import { cellOf, css, paintBurst, paintDisc, paintTexture, paintWord } from './sign-painter.js';

const SHEET = 2048;
const CELL = 256;

// [pack colour, big shape, small accent]
const COLOURWAYS = {
  orange: [HEX.orange, HEX.paper, HEX.tomato],
  mustard: [HEX.mustard, HEX.tomato, HEX.paper],
  tomato: [HEX.tomato, HEX.paper, HEX.mustard],
  teal: [HEX.teal, HEX.paper, HEX.mustard],
  avocado: [HEX.avocado, HEX.mustard, HEX.paper],
};
const COLOUR_ROWS = Object.keys(COLOURWAYS);

const HEADER_WORDS = ['CEREAL', 'SOUPS', 'JUICE', 'SOAP', 'PICKLES', 'BREAD', 'MELONS', 'SNACKS'];

const LABELS = [
  function sunrise(ctx, [, shape, accent]) {
    paintBurst(ctx, 128, 150, 118, 74, 14, shape);
    paintDisc(ctx, 128, 150, 52, accent);
  },
  function bullseye(ctx, [pack, shape, accent]) {
    paintDisc(ctx, 128, 128, 98, shape);
    paintDisc(ctx, 128, 128, 66, accent);
    paintDisc(ctx, 128, 128, 34, pack);
  },
  function parallelStripes(ctx, [, shape, accent]) {
    ctx.fillStyle = css(shape);
    ctx.fillRect(0, 54, 256, 40);
    ctx.fillRect(0, 164, 256, 40);
    ctx.fillStyle = css(accent);
    ctx.fillRect(0, 109, 256, 40);
  },
  function chevron(ctx, [, shape, accent]) {
    ctx.lineWidth = 40;
    [[shape, 56], [accent, 118], [shape, 180]].forEach(([hex, y]) => {
      ctx.strokeStyle = css(hex);
      ctx.beginPath();
      ctx.moveTo(-10, y + 60);
      ctx.lineTo(128, y - 30);
      ctx.lineTo(266, y + 60);
      ctx.stroke();
    });
  },
  function soupBand(ctx, [, shape, accent]) {
    ctx.fillStyle = css(shape);
    ctx.fillRect(0, 118, 256, 138);
    paintDisc(ctx, 128, 122, 50, accent);
  },
  function rainbow(ctx, [pack, shape, accent]) {
    [[122, shape], [94, accent], [66, shape], [38, pack]].forEach(([r, hex]) => paintDisc(ctx, 128, 196, r, hex));
    ctx.fillStyle = css(pack);
    ctx.fillRect(0, 196, 256, 60);
  },
  function daisy(ctx, [, shape, accent]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      paintDisc(ctx, 128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62, 33, shape);
    }
    paintDisc(ctx, 128, 128, 38, accent);
  },
  function halfAndHalf(ctx, [, shape, accent]) {
    ctx.fillStyle = css(shape);
    ctx.fillRect(0, 0, 128, 256);
    paintDisc(ctx, 128, 128, 66, accent);
  },
];

export const LABEL_COUNT = LABELS.length;

const labelCell = (col, row) => cellOf(SHEET, SHEET, col * CELL, row * CELL, CELL, CELL, 5);

export const labelOf = (colourway, design) => labelCell(design % LABEL_COUNT, COLOUR_ROWS.indexOf(colourway));
export const MELON_SKIN = labelCell(0, 5);
export const BREAD_BAG = labelCell(1, 5);
export const PRICE_STRIP = cellOf(SHEET, SHEET, 512, 5 * CELL, 1024, 96, 3);
export const PAPER_STRIP = cellOf(SHEET, SHEET, 512, 5 * CELL + 112, 1024, 96, 3);

export function headerOf(word) {
  const i = HEADER_WORDS.indexOf(word);
  return cellOf(SHEET, SHEET, (i % 2) * 1024, 6 * CELL + Math.floor(i / 2) * 128, 1024, 128, 3);
}

function paintPriceStrip(ctx, x, y, base, ticket, prices) {
  ctx.fillStyle = css(base);
  ctx.fillRect(x, y, 1024, 96);
  prices.forEach((price, i) => {
    ctx.fillStyle = css(ticket);
    ctx.fillRect(x + 40 + i * 256, y + 10, 150, 76);
    paintWord(ctx, price, x + 115 + i * 256, y + 48, 58, HEX.tomato, 140);
  });
}

let printed = null;

export function printGoodsSheet() {
  printed ??= paintTexture(SHEET, SHEET, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, SHEET, SHEET);
    COLOUR_ROWS.forEach((name, row) => {
      LABELS.forEach((paintLabel, col) => {
        ctx.save();
        ctx.translate(col * CELL, row * CELL);
        ctx.beginPath();
        ctx.rect(0, 0, CELL, CELL);
        ctx.clip();
        ctx.fillStyle = css(COLOURWAYS[name][0]);
        ctx.fillRect(0, 0, CELL, CELL);
        paintLabel(ctx, COLOURWAYS[name]);
        ctx.restore();
      });
    });

    const skinY = 5 * CELL;
    ctx.fillStyle = css(HEX.avocado);
    ctx.fillRect(0, skinY, CELL, CELL);
    ctx.fillStyle = css(HEX.ink);
    for (let i = 0; i < 4; i++) ctx.fillRect(14 + i * 64, skinY, 26, CELL);
    ctx.fillStyle = css(HEX.floorB);
    ctx.fillRect(CELL, skinY, CELL, CELL);
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(CELL, skinY + 70, CELL, 116);
    paintWord(ctx, 'LOAF', CELL * 1.5, skinY + 128, 78, HEX.paper, 230);

    paintPriceStrip(ctx, 512, skinY, HEX.mustard, HEX.paper, ['39¢', '2/$1', '59¢', '$1']);
    paintPriceStrip(ctx, 512, skinY + 112, HEX.paper, HEX.mustard, ['25¢', '79¢', '3/$2', '49¢']);

    HEADER_WORDS.forEach((word, i) => {
      const x = (i % 2) * 1024;
      const y = 6 * CELL + Math.floor(i / 2) * 128;
      ctx.fillStyle = css(HEX.paper);
      ctx.fillRect(x, y, 1024, 128);
      ctx.fillStyle = css([HEX.tomato, HEX.teal, HEX.orange, HEX.avocado][i % 4]);
      ctx.fillRect(x, y, 1024, 18);
      ctx.fillRect(x, y + 110, 1024, 18);
      paintWord(ctx, word, x + 512, y + 64, 84, HEX.ink, 900);
    });
    // The bottom-left corner stays white: plain coloured faces sample it.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, SHEET - 24, 24, 24);
  });
  return printed;
}
