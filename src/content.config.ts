import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

// Long-form prose: one Markdown file per project.
const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    year: z.number(),
    status: z.enum(['shipped', 'archived', 'ongoing', 'hackathon']),
    tags: z.array(z.string()).default([]),
    links: z
      .object({ repo: z.string().url(), demo: z.string().url(), paper: z.string().url() })
      .partial()
      .default({}),
    order: z.number().default(100),
    /** Keep a write-up out of the Projects list (and unpublished) without deleting it. */
    hidden: z.boolean().default(false),
  }),
});

// Single-page prose chambers (about, interests).
const pages = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/pages' }),
  schema: z.object({ title: z.string(), description: z.string() }),
});

// One Markdown case study per job: /work/<file-name>.
const work = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
  schema: z.object({
    company: z.string(),
    role: z.string(),
    url: z.string().url().optional(),
    location: z.string(),
    start: z.string(),
    end: z.string(),
    order: z.number(),
    tags: z.array(z.string()).default([]),
  }),
});

// List-style content lives in YAML under src/data.

const highlights = defineCollection({
  loader: file('src/data/highlights.yaml'),
  schema: z.object({
    kind: z.enum(['publication', 'talk', 'achievement']),
    text: z.string(),
    venue: z.string().optional(),
    year: z.number().optional(),
  }),
});

const books = defineCollection({
  loader: file('src/data/books.yaml'),
  schema: z.object({
    title: z.string(),
    author: z.string(),
    year: z.number(),
    note: z.string().optional(),
    fav: z.boolean().default(false),
  }),
});

const recs = defineCollection({
  loader: file('src/data/recs.yaml'),
  schema: z.object({
    category: z.string(),
    name: z.string(),
    url: z.string().url().optional(),
    why: z.string(),
  }),
});

const campfire = defineCollection({
  loader: file('src/data/campfire.yaml'),
  schema: z.object({ text: z.string(), by: z.string().optional() }),
});

export const collections = { projects, pages, work, highlights, books, recs, campfire };
