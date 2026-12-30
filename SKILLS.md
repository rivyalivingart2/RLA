# Skills in this repo

Twenty web design and development skills are installed in `.claude/skills/`. Claude Code (and any agent that reads the Agent Skills format) loads them automatically when this repo is open. They were chosen for building the Rivya Living Art resin website: a picture-led site that has to look hand-made, load fast with large photos, and be found in search.

Star counts are for the whole source repository, taken from public trackers in December 2026. They measure popularity, not quality.

## Start here

Use **one** design-direction skill per page. The six in group 1 overlap and give conflicting advice when mixed.

| Job | Skill to name |
|---|---|
| Pick the palette, fonts and style for the site | `ui-ux-pro-max` |
| Design a new page (home, gallery, product, about) | `frontend-design` or `hallmark` |
| Review and polish a page that already exists | `impeccable` (`/impeccable polish`, `/impeccable audit`) |
| A page looks generic or AI-made | `unslop` |
| Scroll effects for resin pours, reveals, pinned galleries | `gsap-scrolltrigger` |
| Hover, press and transition detail | `emil-design-eng` |
| Check before launch | `web-design-guidelines`, `accessibility-engineering`, `performance-optimization`, `seo-audit` |

Example prompt: `Use ui-ux-pro-max to propose a design system for a handmade resin art store, then build the home page with frontend-design.`

## The 20 skills

### 1. Design direction

| Skill | What it does | Source | Stars | License |
|---|---|---|---|---|
| `frontend-design` | Chooses a distinct visual direction for new pages | [anthropics/skills](https://github.com/anthropics/skills) | 213k | Apache-2.0 |
| `ui-ux-pro-max` | Searchable catalogue of UI styles, palettes and font pairings; generates a design system | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 175k | MIT |
| `impeccable` | Design-director commands: critique, audit, polish, typeset, colorize, animate | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 132k | Apache-2.0 |
| `hallmark` | Builds new pages from dealt themes with a strict quality floor and a lint pass | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 73k | MIT |
| `unslop` | Turns generic-looking UI into a designed interface, in a fixed order of fixes | [heydamir/unslop](https://github.com/heydamir/unslop) | 34k | CC BY 4.0 |
| `web-design-guidelines` | Reviews UI code against Vercel's Web Interface Guidelines, reported as `file:line` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 36k | MIT |

### 2. Motion and interaction

| Skill | What it does | Source | Stars | License |
|---|---|---|---|---|
| `emil-design-eng` | Decides what should animate, then easing, duration and exit | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 68k | MIT |
| `apple-design` | Spring motion, gestures, translucent materials and depth for the web | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 68k | MIT |
| `improve-animations` | Reviews and fixes motion that is janky, slow or excessive | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 68k | MIT |
| `gsap-core` | Official GSAP skill: tweens, easing, stagger, reduced motion | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | 20k | MIT |
| `gsap-scrolltrigger` | Official GSAP skill: scroll-linked animation, pinning, scrub | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | 20k | MIT |

### 3. Front-end engineering and quality

| Skill | What it does | Source | Stars | License |
|---|---|---|---|---|
| `frontend-ui-engineering` | Production-quality, responsive, accessible components and layouts | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 127k | MIT |
| `accessibility-engineering` | WCAG 2.2 AA audit and fixes | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 127k | MIT |
| `performance-optimization` | Core Web Vitals, bundle size, image and load-time fixes | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 127k | MIT |
| `vercel-react-best-practices` | React and Next.js performance rules (only relevant if the site uses React) | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 36k | MIT |
| `webapp-testing` | Tests a local site with Playwright: screenshots, console logs, clicks | [anthropics/skills](https://github.com/anthropics/skills) | 213k | Apache-2.0 |

### 4. Search, copy and conversion

| Skill | What it does | Source | Stars | License |
|---|---|---|---|---|
| `seo-audit` | Technical and on-page SEO audit | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 65k | MIT |
| `schema` | JSON-LD structured data, including Product markup for shop pages | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 65k | MIT |
| `copywriting` | Home, product and landing page copy without AI-sounding phrasing | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 65k | MIT |
| `cro` | Finds why a page or form is not converting and what to change first | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 65k | MIT |

## Left out on purpose

- **taste-skill** ([Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), 135k stars). The skill folder is 122 MB (66 MB of photos) and it registers a hook that runs a Node script each time the agent stops, with a 10-minute timeout. That is too heavy to keep inside a website repo. To use it, install it on your own machine instead: `npx skills add Leonxlnx/taste-skill`.
- **claude-seo** ([AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo), 37k stars). Its skills call scripts from the full plugin and do not work as single folders. Install it as a plugin if you want deeper SEO tooling.

## What was checked, and what was not

Every skill was copied unchanged from the commit listed below. Before copying, each `SKILL.md` was checked for auto-run hooks (none in the installed set), and all files were scanned for instructions aimed at hijacking an agent, for credential access, and for unexpected network destinations. Nothing of that kind was found.

This is not a line-by-line audit. Four skills ship sizeable helper scripts that an agent may run on your machine when you use them: `ui-ux-pro-max` (Python search), `impeccable` and `hallmark` (Node, local browser checks), and `unslop` (Node snapshots). `hallmark` can also call the Together AI image API, only if you set `TOGETHER_API_KEY`. Read a script before approving it if you are unsure.

## Source commits

| Source | Commit | Date |
|---|---|---|
| anthropics/skills | `719bc4d77075` | 2026-12-22 |
| nextlevelbuilder/ui-ux-pro-max-skill | `c5bf3c9af749` | 2026-12-29 |
| pbakaus/impeccable | `98b3a9d307d5` | 2026-12-29 |
| addyosmani/agent-skills | `abeb209c43eb` | 2026-12-29 |
| Nutlope/hallmark | `04977e15f3df` | 2026-11-11 |
| emilkowalski/skills | `3ee2f065beba` | 2026-12-27 |
| coreyhaines31/marketingskills | `47035bbd89c1` | 2026-12-29 |
| vercel-labs/agent-skills | `18e8440f8e9e` | 2026-12-11 |
| heydamir/unslop | `86c7e48a902b` | 2026-12-26 |
| greensock/gsap-skills | `aed9cfd32777` | 2026-04-21 |

To update a skill, replace its folder with the newer upstream copy and update this table.

## Credits and licenses

All skills belong to their authors and are redistributed here unmodified under their own licenses. Full license texts are in `third-party-licenses/`. `vercel-labs/agent-skills` ships no license file; its README states MIT.

`unslop` is by Damir Sokolovsky ([heydamir.design/unslop](https://heydamir.design/unslop)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with no changes made.
