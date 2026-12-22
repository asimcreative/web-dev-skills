---
name: nextjs-seo-metadata
description: Sets up titles, descriptions, canonical URLs, Open Graph share images, robots.txt and sitemaps in a Next.js App Router app with the Metadata API, checked against the installed version. Use when shared links show no image or the wrong title, og:image points to localhost, every page has the home page as canonical, the title template is ignored, sitemap.xml is missing or stale, or staging got indexed. For what a title should say use seo-meta-titles.
license: MIT
---

# Next.js metadata, sitemaps and share images

Most metadata bugs in Next.js come from three behaviors: URLs resolved against a missing or wrong base, shallow merging between layouts and pages, and files prerendered at build time with whatever environment the build had. Each one looks fine in development.

## 1. Facts to collect

- Installed version, and its docs in `node_modules/next/dist/docs/`. Folder names change between versions, so search for `generate-metadata.md`, `opengraph-image.md`, `sitemap.md` and `robots.md`. Precedence rules changed within 16.x.
- The production origin: `https`, with or without `www`, plus `trailingSlash` and `basePath` from `next.config`.
- Whether one build is promoted from staging to production, or each environment builds its own.
- Whether `cacheComponents` is on (see nextjs-caching).
- Existing metadata: search for `generateMetadata`, `export const metadata`, hand-written `<meta>` or `<title>` in layouts, `next/head` and `react-helmet`. Hand-written tags duplicate what the API outputs.

## 2. Root layout: one base, no canonical

```tsx
import type { Metadata } from 'next';

const siteUrl = process.env.SITE_URL;
if (!siteUrl) throw new Error('SITE_URL must be set for the build and for the server');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Acme Shop', template: '%s | Acme Shop' },
  description: 'Hand-made oak furniture, delivered across the UK.',
  openGraph: { siteName: 'Acme Shop', type: 'website', locale: 'en_GB' },
};
```

- **Without `metadataBase` the build only warns.** Share images then point to `http://localhost:3000` and canonicals stay relative. Failing loudly is better.
- **Static and dynamic pages read the variable at different times.** Prerendered pages keep the value from the build; request-time pages read it when the server runs. A build with the real origin and a server started without it gives correct static pages and `localhost` canonicals on dynamic ones. Set the same value in both places, or write the origin in code.
- **`title.template` applies to child segments only**, not to the layout that defines it. Pages set a plain `title`; use `title: { absolute: '...' }` to skip the template.
- **No canonical here.** Metadata is inherited, so `alternates: { canonical: '/' }` in the root layout makes every page that does not set its own declare the home page as canonical.

## 3. Merging is shallow

A page that sets `openGraph` replaces the parent's whole `openGraph` object: `siteName`, `locale` and images vanish. The same goes for `robots`, `twitter` and `alternates`. Keep shared parts in one module and spread them:

```tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPost } from '@/lib/posts';
import { sharedOpenGraph } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/blog/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: { ...sharedOpenGraph, type: 'article', title: post.title, url: `/blog/${post.slug}`, modifiedTime: post.updatedAt },
  };
}
```

- Wrap `getPost` in React `cache()`. `fetch` calls are deduplicated between metadata and page; database calls are not.
- `notFound()` inside `generateMetadata` returns a real 404.
- Set the canonical in every indexable page: path only, no query string, matching the `trailingSlash` setting.
- A file cannot export both `metadata` and `generateMetadata`, and neither works in a `'use client'` file. Move the client part into a child component.
- Search results, filtered lists and account pages get `robots: { index: false, follow: true }`. Do not also block them in robots.txt, or crawlers never see the `noindex`.
- For request-time pages, metadata may be streamed into the `<body>` for normal browsers. Bots in the `htmlLimitedBots` list still get it in `<head>`.
- With Cache Components, a `generateMetadata` that reads uncached data on an otherwise static page fails the build. Cache it with `'use cache'` and return URLs as strings, not `URL` objects.

## 4. Share images

| Need | Use |
| --- | --- |
| One image per section | `opengraph-image.png` plus `opengraph-image.alt.txt` in the segment folder. Over 8 MB (5 MB for `twitter-image`) fails the build |
| Per-post image | `opengraph-image.tsx` returning `ImageResponse` |

```tsx
import { ImageResponse } from 'next/og';
import { getPost } from '@/lib/posts';

export const alt = 'Acme Shop blog post';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#0f172a', color: 'white' }}>
        <div style={{ fontSize: 32 }}>Acme Shop</div>
        <div style={{ fontSize: 72, fontWeight: 700 }}>{post?.title ?? 'Acme Shop'}</div>
      </div>
    ),
    size,
  );
}
```

- Any element with more than one child needs `display: 'flex'`. Otherwise the image request fails at runtime with an error that starts "Expected <div> to have explicit", and the build does not catch it. Grid is not supported.
- Fonts must be `ttf`, `otf` or `woff` (not `woff2`), and the whole image bundle must stay under 500 KB.
- An image under a dynamic segment renders on request even when the page itself is prerendered. Keep its data access cached and cheap.
- With an `opengraph-image`, Next.js also emits `twitter:image` and a large card, so a separate `twitter-image` is rarely needed.
- Do not set `openGraph.images` and an image file for the same page. Which wins changed within 16.x; read the installed `opengraph-image.md`.
- Social platforms cache previews. After a fix, ask the platform's sharing debugger to fetch the page again.

## 5. robots.txt and sitemaps

`robots.ts` and `sitemap.ts` are prerendered at build unless they use request-time data. A `robots.ts` that checks `process.env.DEPLOY_ENV` keeps the build's answer for ever, so a staging build promoted to production stays blocked, or staging gets indexed. When one build serves several environments, read the value at request time:

```ts
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  if (process.env.DEPLOY_ENV !== 'production') return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/search', '/api/'] },
    sitemap: `${process.env.SITE_URL}/sitemap.xml`,
  };
}
```

- List only canonical, indexable URLs that return 200, built from the same origin as `metadataBase`.
- Use real update dates for `lastModified`. `new Date()` stamps every URL with the build time, and with Cache Components it also makes the sitemap render on every request.
- `generateSitemaps` serves `/products/sitemap/0.xml`, `/1.xml` and so on, but creates no index file: `/products/sitemap.xml` returns 404. List each file in robots.txt or write an index route. Each file holds at most 50,000 URLs.
- In 16 the sitemap function receives `id` as a promise of a string. Convert it with `Number(await props.id)` before doing arithmetic.
- For what belongs in robots.txt and sitemaps, see seo-robots-sitemaps.

## 6. Prove it

Run `next build` and read the route table: `○` is built once, `ƒ` renders per request. Then start the production server with the production environment and check the real output:

```bash
BASE=http://127.0.0.1:3000
for path in / /about /blog/hello '/search?q=test'; do
  echo "== $path"
  curl -s "$BASE$path" | grep -o -E '<title>[^<]*</title>|<link rel="canonical"[^>]*>|<meta property="og:(title|url|image)"[^>]*>|<meta name="robots"[^>]*>'
done
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' "$BASE/blog/hello/opengraph-image"
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/blog/no-such-post"
curl -s "$BASE/robots.txt" && curl -s "$BASE/sitemap.xml" | head -20
```

Expect one title per page, a canonical per page with the production origin, no `localhost`, an image that returns `200 image/png`, and 404 for a missing post. Repeat one page with `-A "facebookexternalhit/1.1"`.

## Report

List the metadata set per route type, the canonical rule, the share image source per section, the robots and sitemap URLs, and the curl results. Changing robots.txt, adding `noindex`, removing sitemap URLs or changing canonicals of indexed pages on production needs the user's approval.
