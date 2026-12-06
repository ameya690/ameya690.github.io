import { getCollection } from 'astro:content';

export const site = {
  name: 'Ameya Panchpor',
  tagline: 'Software (AI) engineer',
  description: 'Ameya Panchpor’s corner of the internet: work, projects, books and things worth sharing.',
  email: 'ameya.panchpor@gmail.com',
  links: [
    { label: 'GitHub', handle: 'ameya690', url: 'https://github.com/ameya690' },
    { label: 'LinkedIn', handle: 'ameya-panchpor', url: 'https://www.linkedin.com/in/ameya-panchpor/' },
    { label: 'X', handle: 'panchman_690', url: 'https://x.com/panchman_690' },
  ],
};

export type GlyphName =
  | 'hand' | 'spear' | 'cairn' | 'smoke' | 'tally' | 'point' | 'bison' | 'fire' | 'exit';

export interface Chamber {
  slug: string;
  label: string;
  title: string;
  description: string;
  glyph: GlyphName;
  side: 'left' | 'right';
  /** Data-backed chambers hide themselves (icon and page) while their collection is empty. */
  collection?: 'books' | 'recs' | 'campfire';
}

const all: Chamber[] = [
  { slug: 'about', label: 'About', title: 'About', description: 'Who I am and how I got here.', glyph: 'hand', side: 'left' },
  { slug: 'work', label: 'Work', title: 'Work', description: 'Where I’ve worked and what I did there.', glyph: 'spear', side: 'left' },
  { slug: 'projects', label: 'Projects', title: 'Projects', description: 'Things I’ve built and tinkered with.', glyph: 'cairn', side: 'left' },
  { slug: 'contact', label: 'Contact', title: 'Contact', description: 'Ways to reach me.', glyph: 'smoke', side: 'left' },
  { slug: 'bookshelf', label: 'Bookshelf', title: 'Bookshelf', description: 'What I’ve been reading.', glyph: 'tally', side: 'right', collection: 'books' },
  { slug: 'recommendations', label: 'Recommendations', title: 'Recommendations', description: 'Things I think you’d like.', glyph: 'point', side: 'right', collection: 'recs' },
  { slug: 'interests', label: 'Interests', title: 'Interests', description: 'What I think about when I’m not working.', glyph: 'bison', side: 'right' },
  { slug: 'campfire', label: 'Campfire', title: 'Campfire', description: 'Sit by the fire for a while.', glyph: 'fire', side: 'right', collection: 'campfire' },
];

/** Chambers that currently have content, in display order. */
export async function getChambers(): Promise<Chamber[]> {
  const visible = await Promise.all(
    all.map(async (c) => (c.collection ? (await getCollection(c.collection)).length > 0 : true)),
  );
  return all.filter((_, i) => visible[i]);
}
