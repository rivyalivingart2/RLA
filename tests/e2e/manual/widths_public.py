import sys, asyncio, json
from playwright.async_api import async_playwright
from common import BASE, CHROME, OUT, PW, sql
WIDTHS=[360,390,768,1024,1440,1920]
PAGES={"order":"/en/shop/river-channel/order","order_gift":"/en/shop/river-channel/order","custom":"/en/custom-order","product":"/en/shop/river-channel","home":"/en","process":"/en/process","custom_hi":"/hi/custom-order"}
_codes=sql("select order_code from orders order by created_at desc limit 1")
if _codes: PAGES["receipt"]="/en/order/"+_codes[0][0]
# These pages exist only while something is published: run flow_creations.py keep first.
_piece=sql("select slug from creations where status='published' order by slug limit 1")
if _piece: PAGES.update({"creations":"/en/creations","creation":"/en/creations/"+_piece[0][0]})
if sql("select id from testimonials where status='published' limit 1"): PAGES["testimonials"]="/en/testimonials"
async def main():
    only=sys.argv[1:] 
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for name,path in PAGES.items():
            if only and name not in only: continue
            for w in WIDTHS:
                ctx=await b.new_context(viewport={"width":w,"height":800 if w<768 else 900}, reduced_motion="reduce")
                page=await ctx.new_page(); errs=[]
                page.on("console", lambda m: errs.append(m.text[:140]) if m.type=="error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)[:140]))
                r=await page.goto(BASE+path, wait_until="networkidle")
                # scroll through so scroll-driven reveals and lazy images run
                h=await page.evaluate("document.documentElement.scrollHeight")
                y=0
                while y<h:
                    await page.evaluate(f"window.scrollTo(0,{y})"); await page.wait_for_timeout(120); y+=500
                await page.wait_for_load_state("networkidle"); await page.evaluate("window.scrollTo(0,0)"); await page.wait_for_timeout(200)
                m=await page.evaluate("""()=>{
                  const vw=document.documentElement.clientWidth;
                  const over=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>vw+1||r.left<-1)&&getComputedStyle(e).position!=='fixed'&&!e.closest('[aria-hidden=true]')&&!e.closest('.overflow-x-auto')}).slice(0,4).map(e=>e.tagName+'.'+(e.className.toString().slice(0,40)));
                  const small=[...document.querySelectorAll('a,button,input,select,textarea')].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&r.height<44&&s.display!=='inline'&&e.type!=='checkbox'&&e.type!=='radio'}).slice(0,5).map(e=>e.tagName+':'+(e.innerText||e.name||'').slice(0,18)+':'+Math.round(e.getBoundingClientRect().height));
                  const imgs=[...document.images].filter(i=>i.currentSrc && i.complete && i.naturalWidth===0).length;
                  return {sw:document.documentElement.scrollWidth,vw,over,small,imgs,h1:document.querySelectorAll('h1').length,lang:document.documentElement.lang}
                }""")
                flag="OK " if (m["sw"]<=m["vw"] and not errs and not m["over"] and m["imgs"]==0 and m["h1"]==1) else "!! "
                ex=[e for e in errs if "404" not in e] if name=="notfound" else errs
                if name=="notfound" and m["sw"]<=m["vw"] and not ex and not m["over"]: flag="OK "
                print(flag,name,w,r.status,"sw",m["sw"],"over",m["over"],"smallTargets",m["small"],"brokenImgs",m["imgs"],"h1",m["h1"],"lang",m["lang"],"errs",ex[:2])
                if w in (390,1440) or flag!="OK ":
                    await page.screenshot(path=f"{OUT}/{name}_{w}.png", full_page=False)
                await ctx.close()
        await b.close()
asyncio.run(main())
