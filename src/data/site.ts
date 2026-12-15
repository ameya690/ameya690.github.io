import { getCollection } from 'astro:content';

export const site = {
  name: 'Ameya Panchpor',
  bio: 'Software (AI) engineer based in SF. I build cool and interesting Full Stack AI systems, from notebook to production.',
  description:
    'Ameya Panchpor is a software (AI) engineer who builds machine learning systems. Work, projects and writing.',
  welcome: ['Hello, traveller. Welcome to my corner of the internet.', 'Brush your hand across the flowers and stay a while.'],
  /**
   * What fills the hero area:
   * - 'seasons': a dense grove whose trees grow under the cursor, in the season of where it is
   * - 'landscape': Stitched landscape, ridges, a river and blossoming trees embroidered under the cursor
   * - 'thread': Threadwave, a curling sea embroidered under the cursor
   * - 'tiles': Moroccan tiles that lay themselves under the cursor
   * - 'cave': the looping cave video
   * Add ?hero=<name> to any URL to try another one.
   */
  hero: 'seasons' as 'seasons' | 'landscape' | 'thread' | 'tiles' | 'cave',
  email: 'ameya.panchpor@gmail.com',
  links: [
    { label: 'GitHub', url: 'https://github.com/ameya690' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/ameya-panchpor/' },
    { label: 'X', url: 'https://x.com/panchman_690' },
  ],
};

export interface Section {
  slug: string;
  label: string;
  description: string;
  /** Data-backed sections stay hidden (link and page) while their collection is empty. */
  collection?: 'books';
}

const all: Section[] = [
  { slug: 'about', label: 'About', description: 'Who I am and how I got here.' },
  { slug: 'work', label: 'Work', description: 'Where I’ve worked and what I did there.' },
  { slug: 'projects', label: 'Projects', description: 'Things I’ve built and tinkered with.' },
  { slug: 'writing', label: 'Writing', description: 'Publications and talks.' },
  { slug: 'bookshelf', label: 'Bookshelf', description: 'What I’ve been reading.', collection: 'books' },
];

/** Sections that currently have content, in display order. */
export async function getSections(): Promise<Section[]> {
  const visible = await Promise.all(
    all.map(async (s) => (s.collection ? (await getCollection(s.collection)).length > 0 : true)),
  );
  return all.filter((_, i) => visible[i]);
}

export async function getProjects() {
  return (await getCollection('projects', (p) => !p.data.hidden)).sort(
    (a, b) => a.data.order - b.data.order || b.data.year - a.data.year,
  );
}

export async function getJobs() {
  return (await getCollection('work')).sort((a, b) => a.data.order - b.data.order);
}
