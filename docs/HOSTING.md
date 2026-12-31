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
| Customers' photos and Studio uploads | Stored through one storage module (`src/lib/storage`). The default store is the Neon database itself, so files do not live on either host and nothing has to be moved when the host changes. |
| Product images, fonts, logo | Files in the repository. |
| Images, caching, the `/studio` guard, the language redirect | Standard Next.js features that both hosts support. |
| Host config | `netlify.toml` is read only by Netlify. Vercel needs no config file. |

Code rule: never import a host's own package (`@netlify/*`, `@vercel/*`) outside `src/lib/storage`.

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
