// Builds public/og.jpg (1200×630) from the video poster frame. Run: node scripts/make-og.mjs
import sharp from 'sharp';

const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect x="0" y="0" width="440" height="630" fill="#16130f"/>
  <text x="48" y="96" font-family="Georgia" font-size="46" fill="#f1e6d2">Ameya Panchpor</text>
  <text x="48" y="146" font-family="Helvetica, Arial" font-size="24" fill="#a3967f">Software (AI) engineer</text>
  <text x="48" y="560" font-family="Georgia" font-style="italic" font-size="26" fill="#f1e6d2">Welcome to my cave,</text>
  <text x="48" y="596" font-family="Georgia" font-style="italic" font-size="26" fill="#e39a4f">fellow traveller.</text>
</svg>`);

const cave = await sharp('src/assets/cave-poster.jpg').resize(760, 630, { fit: 'cover', position: 'centre' }).toBuffer();

await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#0f0d0b' } })
  .composite([{ input: cave, left: 440, top: 0 }, { input: text }])
  .jpeg({ quality: 82 })
  .toFile('public/og.jpg');
