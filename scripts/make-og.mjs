// Builds public/og.jpg (1200×630) from the video poster frame. Run: node scripts/make-og.mjs
import sharp from 'sharp';

const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect x="60" y="215" width="580" height="200" rx="22" fill="rgba(30,18,10,.45)"/>
  <text x="96" y="300" font-family="Georgia" font-weight="bold" font-size="62" fill="#fff7ec">Ameya Panchpor</text>
  <text x="98" y="368" font-family="Georgia" font-style="italic" font-size="34" fill="#ffd7ae">a corner of the internet</text>
</svg>`);

await sharp('src/assets/cave-poster.jpg')
  .resize(1200, 630, { fit: 'cover', position: 'centre' })
  .composite([{ input: text }])
  .jpeg({ quality: 82 })
  .toFile('public/og.jpg');
