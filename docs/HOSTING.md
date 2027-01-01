# Hosting

The site can run on Netlify or on Vercel with the same code. Nothing in `src/` depends on either host.

## Rule: nothing is deployed without the owner's permission

Both hosts rebuild the site by themselves whenever the `main` branch changes. So:

- Work is saved to other branches on GitHub. That does not deploy anything, as long as the host is set to build only `main` (the default on both).
- `main` is changed only when the owner says "deploy" (or "push to Netlify" / "push to Vercel"). That one merge is the deploy.
- No pull requests are opened without permission either, because both hosts build a preview for every pull request.

## What keeps the site portable

| Part | How it stays host-neutral |
|---|---|
| Build | Both hosts run `npm run build`. That script first brings the database up to date, then builds. No host-specific build command. Each database change runs completely or not at all, so a failed build leaves the database as it was. |
| Settings | The same environment variables on both hosts (listed below). |
| Database | Neon, reached over the internet from either host. |
| Customers' photos and Studio uploads | Stored through one storage module (`src/lib/storage`). The default store is the Neon database itself, so files do not live on either host and nothing has to be moved when the host changes. See "Uploaded files" below. |
| The product images that came with the site, fonts, logo | Files in the repository. |
| Images, caching, the `/studio` guard, the language redirect | Standard Next.js features that both hosts support. |
| Host config | `netlify.toml` is read only by Netlify. Vercel needs no config file. |

Code rule: never import a host's own package (`@netlify/*`, `@vercel/*`) outside `src/lib/storage`.

## Uploaded files

Pictures and videos added in Studio, and customers' photos, are kept in this site's own Neon database.

- **Room:** 300 MB for everything together, to stay inside the free database plan. The number is `privateStorageCapBytes` in `src/lib/storage/index.ts`. Studio shows how much is used and says so when it is nearly full. When it is full, customers cannot send photos with an order either.
- **Limits:** a picture up to 20 MB, a video up to 40 MB. They are in `src/features/media/rules.ts`.
- **Request sizes:** hosts refuse requests and answers much above 4 MB. So a file is sent from Studio in parts of 2 MB, kept in those parts, and a video goes to a visitor's browser piece by piece, at most 2 MB in each answer. The largest request of the site is an order with three photos, which the browser makes smaller first. Next.js itself allows 10 MB (`next.config.ts`); the host's own limit still applies.
- **Time:** adding a very large picture takes the server a few seconds, because it makes the smaller copies. A video is stored as it came and is not converted.
- **Traffic:** pictures may be kept by the host's shared cache for a month. Videos are read from the database for every new visitor, which counts towards the database plan's traffic. Keep videos short.
- **Addresses:** `/uploads/…` is served by the site itself, behind the same login lock as every page while the site is private. Uploaded pictures do not use the host's image service, because that fetches over the network and the lock would stop it.

## Environment variables (same names on both hosts)

| Name | Value |
|---|---|
| `DATABASE_URL` | Connection string of the `rla-website` Neon project. Mark it secret. |
| `NEXT_PUBLIC_SITE_URL` | The site's public address, no trailing slash. |
| `WHATSAPP_NUMBER` | Shop WhatsApp number, digits with country code. |
| `SESSION_SECRET` | Long random string for Studio logins (needed from phase 4). |
| `SITE_INDEXABLE` | Leave unset until launch. Set to `true` only when the owner opens the site to Google; until then every page is closed to search engines. |

## Deploy on Netlify

Already set up as the `rla2` project: it builds `main` with `npm run build` and has the variables above. It is locked behind the Netlify team login until launch.

## Deploy on Vercel

1. In Vercel choose Add New > Project and import the `rivyalivingart2/RLA` repository.
2. Leave the detected Next.js settings as they are.
3. Add the environment variables above (Production).
4. Deploy.

Cost note: Vercel's free Hobby plan is for personal, non-commercial use only. Running the shop on Vercel needs the paid Pro plan, so the free option for the live site is Netlify.

## Changing host

1. Create the project on the new host and add the environment variables.
2. Deploy `main` there and check the site on the host's own address.
3. Point the domain to the new host.
4. Switch off or delete the project on the old host.

The database and the stored files do not move.
