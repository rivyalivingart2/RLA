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

- **Room:** 300 MB for everything together, to stay inside the free database plan. Uploads to the library stop when all files together, customers' photos included, take up 250 MB. The last 50 MB are kept for customers, so a full library never stops a customer from sending photos with an order. The two numbers are `privateStorageCapBytes` and `libraryStorageCapBytes` in `src/lib/storage/index.ts`. Studio shows how much is used and says so when it is nearly full.
- **Unfinished uploads:** a file counts with its full size as soon as it starts to be sent. One that is left unfinished for a day is removed when anyone in Studio starts the next upload.
- **Limits:** a picture up to 20 MB, a video up to 40 MB. They are in `src/features/media/rules.ts`.
- **Request sizes:** hosts refuse requests much above 4 MB. So a file is sent from Studio in parts of 2 MB and kept in those parts. The largest request of the site is an order with three photos, which the browser makes smaller first. Next.js itself allows 10 MB (`next.config.ts`); the host's own limit still applies.
- **Answer sizes:** a browser asks for a film in pieces, and each answer holds at most 6 MB, read and sent part by part. A request for the whole file is streamed in the same way. Neither is ever in the server's memory as a whole.
- **Time:** adding a very large picture takes the server a few seconds, because it makes the smaller copies. A video is stored as it came and is not converted.
- **What a phone hides in a file:** a picture is saved anew, without the place where it was taken. In an MP4 the notes that hold that place are emptied when it is added; picture and sound stay as they were. A WebM is kept exactly as it came, because phones do not record in it: someone who converts a film to WebM has to leave the place out there.
- **After deleting:** the files are gone from the database at once, but a host's shared cache may go on giving out a picture to someone who has its address, for up to a week. Studio says so before deleting.
- **Addresses:** `/uploads/…` is served by the site itself, behind the same login lock as every page while the site is private. Uploaded pictures do not use the host's image service, because that fetches over the network and the lock would stop it.

### Traffic, and why films have to be short

Neon's free plan allows 5 GB of network traffic a month for the whole project (Neon's plans page, read on 1 January 2027). When it is used up the database stops, and with it orders and Studio. Files travel from the database at double their size.

- **Pages:** the server keeps what the website shows of products, texts and settings for a day, and then reads it from the database again at the next visit. A change in Studio clears the part it belongs to at once (`updateTag`), and nothing on the site depends on the hour, so a shorter time would only use up traffic. Sizes of the answers, measured on the local database on 1 January 2027: all products 380 KB, the questions 63 KB, the list of articles 31 KB, the pages 20 KB, one article 3 KB. So everything together, with each of the 120 articles read once, is under 1 MB for each server the host runs. An article's page reads that article only, not the whole journal (346 KB). The queries name their columns, so a draft waiting in Studio is never read for visitors.
- **Builds:** a build reads everything once more, about 2.3 MB (measured on 1 January 2027 with the starting content). Next.js would keep those answers in `.next/cache` and hand them to the next build for 15 minutes, and hosts keep that folder. So two deploys shortly after each other could have brought back what was hidden or deleted in Studio in between. The connection in `src/db/client.ts` therefore asks for every answer anew (`cache: "no-store"`); keep that.
- **Changes made by hand in the database**, without Studio, show after about a day, or after the next deploy.
- **Pictures:** a host's shared cache may keep each one for a week, so it is read from the database about once a week for each place the host keeps it in.
- **Films:** every visitor who plays one reads it from the database. A film of 10 MB uses about 20 MB each time it is played in full, so about 250 plays use up the whole month.
- **Playing a film again:** the visitor's own browser keeps what it has read for a year, and then asks for nothing. Tried in Chrome's engine on this computer, not on a host: films of 4, 9 and 20 MB cost nothing to play again on the same page, and those of 4 and 9 MB nothing on later visits either. Above 12 MB Chrome does not keep a film for the next visit, and it is read again in full. Other browsers were not tried.
- **The rules for films on public pages:** a film from the library never plays by itself. It is shown as a still with a play button, with `preload="none"`, so that it costs nothing until someone presses play. The film on the home page is a file in `public/videos`, which the host serves without the database, and is never an upload.

## Environment variables (same names on both hosts)

| Name | Value |
|---|---|
| `DATABASE_URL` | Connection string of the `rla-website` Neon project. Mark it secret. |
| `NEXT_PUBLIC_SITE_URL` | The site's public address, no trailing slash. |
| `WHATSAPP_NUMBER` | Shop WhatsApp number, digits with country code. |
| `SESSION_SECRET` | Long random string. It hides visitors' network addresses in the hourly limits, and seals what is searched for in Orders while it stands in the address. Changing it logs nobody out; old links with a search then show every order. |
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
