"""Creations, testimonials and Instagram posts: nothing while they are empty, there at the first visit after publishing, gone at the first visit after hiding or deleting. With the word keep it stops before deleting, so that widths_public.py and widths_studio.py find a page of each."""
import asyncio, re, sys, urllib.error, urllib.request
from playwright.async_api import async_playwright
from common import BASE, CHROME, PW, sql

LOCALES = ["en", "hi", "gu"]
# Made up, and worded so that nobody could take them for real. "secret" stands where only staff may read it.
TITLE, NAME, QUOTE, SECRET = "Test entry one", "Test person one", "These are the words of test entry one.", "Secret of the test"
PIECE = "/creations/test-entry-one"
keep = "keep" in sys.argv[1:]
failed = []


def check(what, ok, more=""):
    print("OK " if ok else "!! ", what, more if not ok else "")
    if not ok: failed.append(what)


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_): return None


def visit(path):
    """The page as a visitor's first request gets it: its status and its HTML."""
    try:
        answer = urllib.request.build_opener(urllib.request.ProxyHandler({}), Stay).open(BASE + path)
    except urllib.error.HTTPError as error:
        answer = error
    return answer.status, answer.read().decode("utf8")


def look(when, creations, testimonials, instagram=False):
    """Every page that shows them, in each language: there or not there, with its links and its section of the home page."""
    for lang in LOCALES:
        for path, there in [("/creations", creations), (PIECE, creations), ("/testimonials", testimonials)]:
            status, html = visit(f"/{lang}{path}")
            check(f"{when}: /{lang}{path} {'opens' if there else 'is not found'}", status == (200 if there else 404), status)
            check(f"{when}: /{lang}{path} says nothing that is for staff", SECRET not in html and "approvedOn" not in html)
        _, home = visit(f"/{lang}")
        links = re.findall(r'href="([^"]+)"', home)
        for name, there in [("creations", creations), ("testimonials", testimonials), ("instagram", instagram)]:
            check(f"{when}: the home page in {lang} {'has' if there else 'has no'} section {name}", (f'id="{name}"' in home) == there)
        for path, there in [("/creations", creations), ("/testimonials", testimonials)]:
            check(f"{when}: the menus in {lang} {'name' if there else 'do not name'} {path}", (f"/{lang}{path}" in links) == there)


async def main():
    # One of the site's own pictures, called real here only, so that the window offers it for a creation.
    picture, words = sql("select id, alt::text from media order by url limit 1")[0]
    sql(f"""update media set visualization = false, alt = '{{"en":"Test picture, not a real photograph"}}' where id = '{picture}'""")
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); page = await ctx.new_page(); page.set_default_timeout(15000)
        outside = []; page.on("request", lambda r: outside.append(r.url) if "instagram.com" in r.url else None)
        button = lambda name, where=None: (where or page).get_by_role("button", name=name, exact=True)
        async def open_editor(address):
            await page.goto(BASE + address, wait_until="networkidle"); await page.get_by_role("region", name="Save and publish").wait_for()
        async def publish():
            """Writes where it comes from and the permission, and publishes."""
            await page.get_by_label("Source", exact=True).fill(SECRET); await page.get_by_label("Permission", exact=True).last.fill(SECRET)
            await page.get_by_role("button", name=re.compile("^Today")).click()
            await button("Publish").click(); await page.get_by_text("Published. Visitors see this version now.").wait_for()
        async def delete(kind):
            await button(f"Delete this {kind}").click(); await button("Delete for good", page.get_by_role("alertdialog")).click()
            await page.wait_for_url(f"**/studio/{kind}s"); await page.get_by_text(f"Deleted: a {kind}").wait_for()

        await page.goto(BASE + "/studio/login", wait_until="networkidle")
        await page.locator("input[name=login]").fill("owner@example.com"); await page.locator("input[name=password]").fill(PW)
        await button("Log in").click(); await page.wait_for_url("**/studio")
        look("empty", False, False)

        # One creation, started, filled and published by its own screens.
        await page.goto(BASE + "/studio/creations/new", wait_until="networkidle"); await page.get_by_label("Title in English").fill(TITLE)
        await button("Start the creation").click(); await page.wait_for_url(re.compile(r"creations/[0-9a-f-]{36}$")); creation = page.url.replace(BASE, "")
        await open_editor(creation)
        await button("Add pictures or films").click(); window = page.get_by_role("dialog")
        await window.get_by_role("button", name=re.compile("^Test picture, not a real photograph")).click(); await window.get_by_role("button", name=re.compile(r"^Add 1")).click()
        await button("Save draft").click(); await page.get_by_text(re.compile(r"^Draft saved\. ")).first.wait_for()
        look("a draft", False, False)
        await publish(); look("a creation published", True, False)

        # One testimonial.
        await page.goto(BASE + "/studio/testimonials/new", wait_until="networkidle"); await page.get_by_label("What the customer said").fill(QUOTE); await page.get_by_label("Name", exact=True).fill(NAME)
        await button("Start the testimonial").click(); await page.wait_for_url(re.compile(r"testimonials/[0-9a-f-]{36}$")); testimonial = page.url.replace(BASE, "")
        await open_editor(testimonial); await publish(); look("both published", True, True)
        check("the quote stands on its page and on the home page", all(QUOTE in visit(path)[1] for path in ["/en/testimonials", "/hi"]))

        # Hidden from the list, and shown again from its editor.
        await page.goto(BASE + "/studio/creations", wait_until="networkidle"); await page.get_by_role("row").filter(has_text=TITLE).get_by_role("checkbox").check()
        await button("Hide").click(); await button("Hide the creation").click(); await page.get_by_text("1 creation is hidden from the website now.").wait_for()
        look("the creation hidden", False, True)
        await open_editor(creation); await button("Show again").click(); await button("Show it again").click(); await page.get_by_text("The creation is on the website again.").wait_for()
        look("the creation shown again", True, True)

        # An Instagram post. Its code is made up, and nothing may be asked of Instagram.
        await page.goto(BASE + "/studio/instagram", wait_until="networkidle"); await page.get_by_label("Address of a post or reel").fill("https://www.instagram.com/p/TESTcode1/")
        await button("Add the post").click(); await page.get_by_text(re.compile("^Added")).wait_for()
        look("a post added", True, True, instagram=True)
        await page.goto(BASE + "/en", wait_until="networkidle"); await page.locator("#instagram").scroll_into_view_if_needed(); await page.wait_for_timeout(800)
        check("the home page asks Instagram for nothing by itself", not outside, outside)
        if keep: return await b.close()
        await page.goto(BASE + "/studio/instagram", wait_until="networkidle"); await page.get_by_role("button", name=re.compile("^Remove")).click(); await button("Remove it").click(); await page.get_by_text("No posts yet.").wait_for()
        look("the post removed", True, True)

        # The permission is taken back: nothing is left but the line that one was deleted.
        await open_editor(testimonial); await delete("testimonial"); look("the testimonial deleted", True, False)
        await open_editor(creation); await delete("creation"); look("both deleted", False, False)
        left = str([sql(f"select * from {table}") for table in ["creations", "testimonials", "creation_images", "activity_log", "redirects"]] + sql("select entity_type, snapshot::text from revisions"))
        check("no title, name, words or source of them in the database", not any(words in left for words in [TITLE, NAME, QUOTE, SECRET, "test-entry-one"]))
        print("log:", [row[0] for row in sql("select summary from activity_log where entity_type in ('creation','testimonial') order by created_at")])
        words = words.replace("'", "''")
        sql(f"update media set visualization = true, alt = '{words}' where id = '{picture}'")
        await b.close()


asyncio.run(main())
print("everything passed" if not failed else f"{len(failed)} failed: {failed}")
raise SystemExit(1 if failed else 0)
