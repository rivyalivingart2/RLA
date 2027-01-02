"""Studio's work with orders: the board, price and approval, an order by hand, the card, the export, deleting. Run it after flow_studio.py: it logs in as that owner and uses its first order."""
import asyncio, csv, io, re
from playwright.async_api import async_playwright
from common import BASE, CHROME, PW, sql

CHECKS=[]
def check(what, ok, more=""):
    CHECKS.append(bool(ok)); print("ok  " if ok else "!!  ", what, more)

def found(words):
    """The tables that hold one of these words anywhere. Empty after a deletion."""
    tables=[row[0] for row in sql("select table_name from information_schema.tables where table_schema='public'")]
    return [(word, table) for word in words for table in tables if int(sql(f"select count(*) from \"{table}\" x where x::text ilike '%{word}%'")[0][0])]

async def main():
    first=sql("select order_code from orders where customer_name='Test Customer One'")[0][0]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx=await b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True); page=await ctx.new_page()
        errs=[]; page.on("console", lambda m: errs.append(m.text[:160]) if m.type=="error" else None); page.on("pageerror", lambda e: errs.append(str(e)[:160]))
        main_=page.locator("main"); win=page.get_by_role("dialog").or_(page.get_by_role("alertdialog"))
        async def go(path): await page.goto(BASE+path, wait_until="networkidle")
        def status(): return sql(f"select status from orders where order_code='{first}'")[0][0]
        async def press(name, scope=None): await (scope or page).get_by_role("button", name=name, exact=True).first.click()
        await go("/studio/login"); await page.locator("input[name=login]").fill("owner@example.com"); await page.locator("input[name=password]").fill(PW); await press("Log in"); await page.wait_for_url("**/studio")

        # The board, by its menu. Making asks for a reason while something is not approved.
        await go("/studio/orders?view=board"); await page.locator(f'[data-menu="{first}"]').click(); await page.get_by_role("menuitem", name="Confirmed").click(); await page.wait_for_selector("text=is in Confirmed now.")
        check("moved to Confirmed on the board", status()=="confirmed")
        await page.locator(f'[data-menu="{first}"]').click(); await page.get_by_role("menuitem", name="Making").click(); await win.wait_for()
        check("Making asks for a reason first", "Start making without every approval?" in await win.inner_text() and status()=="confirmed"); await press("Keep it in Confirmed", win); await win.wait_for(state="hidden")

        # Price and approval, then Making without a reason.
        await go("/studio/orders/"+first); await page.get_by_role("button", name=re.compile("^Write it down")).click(); await win.locator("input[name=price]").fill("12,500"); await press("Save the price", win); await win.wait_for(state="hidden"); await page.wait_for_selector("text=₹12,500")
        await press("Record an approval"); await win.get_by_label("All of them").check(force=True); await win.get_by_label("WhatsApp").check(force=True); await press("Save the approval", win); await win.wait_for(state="hidden"); await page.wait_for_selector("text=Approved")
        await press("Start making"); await page.wait_for_selector("text=Moved to Making."); check("Making without a reason once all is approved", status()=="making")

        # The card names nobody until it is asked to.
        await go(f"/studio/orders/{first}/card"); sheet=page.locator("article"); before=await sheet.inner_text(); await page.get_by_role("checkbox").first.check(force=True)
        check("the card names the customer only after the tick, and never the price", "Test Customer One" not in before and "Test Customer One" in await sheet.inner_text() and "12,500" not in await sheet.inner_text())

        # An order by hand with the least that is needed.
        await go("/studio/orders/new"); await page.locator("input[name=name]").fill("Test Customer Three"); await page.locator("input[name=phone]").fill("90000 00003"); await page.locator("input[name=channel][value=phone]").check(force=True); await page.locator("input[name=consentNote]").fill("Said yes on the phone")
        await page.get_by_label("Something else").check(force=True); await page.locator("[name='answer.idea']").fill("=A small box for a ring"); await press("Save the order"); await page.wait_for_url(re.compile(r"/orders/RLA-")); await page.get_by_role("heading", level=1).wait_for()
        by_hand=page.url.rsplit("/",1)[1]; check("added by hand, without an address", "No address yet" in await main_.inner_text())

        # The export.
        await go("/studio/orders"); await press("Export"); await win.get_by_role("checkbox").check(force=True); await page.wait_for_timeout(900)
        async with page.expect_download() as waiting: await press("Download the file", win)
        raw=open(await (await waiting.value).path(),"rb").read(); rows=list(csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline="")))
        check("the file has every order, a byte order mark and no formula", raw[:3]==b"\xef\xbb\xbf" and len(rows)-1==int(sql("select count(*) from orders")[0][0]) and not any(re.match(r"[=+\-@\t\r]", cell) for row in rows for cell in row))
        check("the export stands in the activity log", "with names" in sql("select summary from activity_log where action='order.export' order by created_at desc limit 1")[0][0])

        # Deleting: an open order cannot go, a cancelled one goes when the customer asks.
        await go(f"/studio/orders/privacy?order={by_hand}"); await page.wait_for_selector("text=1 order found"); check("an open order cannot be ticked", await main_.get_by_role("checkbox").count()==0)
        await go("/studio/orders/"+by_hand); await press("Other status"); await win.get_by_label("Cancelled").check(force=True); await win.locator("textarea[name=reason]").fill("Asked us to stop"); await press("Change the status", win); await win.wait_for(state="hidden")
        await go(f"/studio/orders/privacy?order={by_hand}"); await page.wait_for_selector("text=1 order found"); await main_.get_by_role("checkbox").check(force=True); await page.locator("main input[type=date]").fill(sql("select (now() at time zone 'Asia/Kolkata')::date::text")[0][0]); await press("Delete 1 whole order"); await press("Delete for good", win); await page.wait_for_selector("text=Deleted for good")
        check("nothing of the customer is in any table", not found(["Customer Three","9000000003","box for a ring","Said yes on the phone","Asked us to stop"]), found(["Customer Three","9000000003","box for a ring","Said yes on the phone","Asked us to stop"]))
        await go("/studio/orders/"+by_hand); check("its page says that the data was deleted", "This order's data was deleted on" in await main_.inner_text())
        check("no console errors", not errs, errs[:3])
        await b.close()
    print(f"{sum(CHECKS)}/{len(CHECKS)} checks passed")
asyncio.run(main())
