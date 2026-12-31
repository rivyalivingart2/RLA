import asyncio, json, urllib.request
from playwright.async_api import async_playwright
from common import BASE, CHROME, OUT, PW, sql
async def main():
    slug=sql("select slug from faqs order by slug limit 1")[0][0]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx=await b.new_context(); page=await ctx.new_page()
        await page.goto(BASE+"/studio/login", wait_until="networkidle")
        await page.locator("input[name=login]").fill("owner@example.com"); await page.locator("input[name=password]").fill(PW)
        await page.get_by_role("button", name="Log in").click(); await page.wait_for_url("**/studio")
        async def seen(url, text):
            out=[]
            for i in range(3):
                r=await ctx.request.get(BASE+url); body=await r.text(); out.append((text in body, r.headers.get("x-nextjs-cache"), r.headers.get("x-nextjs-postponed"))); await asyncio.sleep(1)
            return out
        for n in ["first","second"]:
            mark=f"Edited {n} time in Studio."
            await page.goto(BASE+"/studio/pages/faq/"+slug, wait_until="networkidle")
            ta=page.locator("textarea[name=answer]"); await ta.fill((await ta.input_value()).split("\n\nEdited")[0]+"\n\n"+mark)
            await page.get_by_role("button", name="Save").click(); await page.wait_for_selector("[role=status]:not([id^=__next])")
            print("faq page", slug, "shows edit", n, ":", await seen("/en/faq/"+slug, mark), "| list page:", (await seen("/en/faq", "x"))[0][1:])
        for status in ["published","draft"]:
            await page.goto(BASE+"/studio/pages", wait_until="networkidle"); await page.locator("input[name=slug][value=delivery]").check(force=True)
            await page.locator("select[name=status]").select_option(status); await page.get_by_role("button", name="Apply").click(); await page.wait_for_selector("[role=status]:not([id^=__next])")
            print(status, "policy page shows draft notice:", await seen("/en/policies/delivery","Draft, not yet approved"))
        await b.close()
asyncio.run(main())
