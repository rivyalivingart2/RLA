import sys, asyncio, json, urllib.request
from playwright.async_api import async_playwright
from common import BASE, CHROME, OUT, PW, sql
WIDTHS=[360,390,768,1024,1440,1920]
code=sql("select order_code from orders where assigned_to is not null limit 1")[0][0]
slug=sql("select slug from faqs order by slug limit 1")[0][0]
article=sql("select slug from blog_posts order by slug limit 1")[0][0]
product=sql("select id from products order by id limit 1")[0][0]
picture=sql("select id from media order by created_at desc, id limit 1")[0][0]
PAGES={"login":"/studio/login","setpw":"/studio/set-password/not-a-real-link","dash":"/studio","orders":"/studio/orders","board":"/studio/orders?view=board","order":"/studio/orders/"+code,"ordercard":"/studio/orders/"+code+"/card","ordernew":"/studio/orders/new","privacy":"/studio/orders/privacy","privacyasked":"/studio/orders/privacy?order="+code,"reviews":"/studio/reviews","content":"/studio/pages","page":"/studio/pages/page/privacy","journal":"/studio/pages/journal","articlenew":"/studio/pages/journal/new","article":"/studio/pages/journal/"+article,"articlepreview":"/studio/pages/journal/"+article+"/preview","faqs":"/studio/pages/questions","faqnew":"/studio/pages/questions/new","faqedit":"/studio/pages/questions/"+slug,"home":"/studio/pages/home","homesection":"/studio/pages/home/hero","homepreview":"/studio/pages/home/preview","settings":"/studio/settings","staff":"/studio/staff","activity":"/studio/activity","products":"/studio/products","productnew":"/studio/products/new","product":"/studio/products/"+product,"preview":"/studio/products/"+product+"/preview","categories":"/studio/products/categories","creations":"/studio/creations","creationnew":"/studio/creations/new","creationsorder":"/studio/creations/order","testimonials":"/studio/testimonials","testimonialnew":"/studio/testimonials/new","testimonialsorder":"/studio/testimonials/order","instagram":"/studio/instagram","media":"/studio/media","mediaitem":"/studio/media/"+picture}
# The editors need an entry to open: run flow_creations.py keep first.
_piece=sql("select id from creations order by id limit 1"); _words=sql("select id from testimonials order by id limit 1")
if _piece: PAGES.update({"creation":"/studio/creations/"+_piece[0][0],"creationpreview":"/studio/creations/"+_piece[0][0]+"/preview"})
if _words: PAGES["testimonial"]="/studio/testimonials/"+_words[0][0]
async def main():
    only=sys.argv[1:]; bad=0; n=0
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        c0=await b.new_context(); pg=await c0.new_page()
        await pg.goto(BASE+"/studio/login", wait_until="networkidle"); await pg.locator("input[name=login]").fill("owner@example.com"); await pg.locator("input[name=password]").fill(PW)
        await pg.get_by_role("button", name="Log in").click(); await pg.wait_for_url("**/studio"); state=await c0.storage_state(); await c0.close()
        for name,path in PAGES.items():
            if only and name not in only: continue
            for w in WIDTHS:
                ctx=await b.new_context(viewport={"width":w,"height":800 if w<768 else 900}, reduced_motion="reduce", storage_state=None if name in("login","setpw") else state)
                page=await ctx.new_page(); errs=[]
                page.on("console", lambda m: errs.append(m.text[:140]) if m.type=="error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)[:140]))
                r=await page.goto(BASE+path, wait_until="networkidle")
                m=await page.evaluate("""()=>{
                  const vw=document.documentElement.clientWidth;
                  const over=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>vw+1||r.left<-1)&&getComputedStyle(e).position!=='fixed'&&!e.closest('[aria-hidden=true]')&&!e.closest('.overflow-x-auto')}).slice(0,4).map(e=>e.tagName+'.'+(e.className.toString().slice(0,40)));
                  const seen=e=>!e.closest('[aria-hidden=true]');
                  const small=[...document.querySelectorAll('a,button,input,select,textarea')].filter(e=>seen(e)&&(()=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&r.height<40&&s.display!=='inline'&&e.type!=='checkbox'&&e.type!=='radio'&&e.type!=='hidden'})()).slice(0,5).map(e=>e.tagName+':'+(e.innerText||e.name||'').slice(0,18)+':'+Math.round(e.getBoundingClientRect().height));
                  const imgs=[...document.images].filter(i=>i.currentSrc && i.complete && i.naturalWidth===0).length;
                  const unl=[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(e=>seen(e)&&e.offsetParent&&!(e.labels&&e.labels.length)&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>e.name).slice(0,4);
                  return {sw:document.documentElement.scrollWidth,vw,over,small,imgs,unl,h1:[...document.querySelectorAll('h1')].filter(e=>e.offsetParent).length,title:document.title}
                }""")
                ok=(m["sw"]<=m["vw"] and not errs and not m["over"] and m["imgs"]==0 and m["h1"]==1 and not m["small"] and not m["unl"] and r.status==200)
                n+=1; bad+=0 if ok else 1
                if not ok: print("!! ",name,w,r.status,"sw",m["sw"],"over",m["over"],"small",m["small"],"imgs",m["imgs"],"unlabelled",m["unl"],"h1",m["h1"],"errs",errs[:2])
                if w in (390,1440): await page.screenshot(path=f"{OUT}/st_{name}_{w}.png", full_page=True)
                if w==1440: print("   ",name,"title:",m["title"])
                await ctx.close()
        await b.close()
    print(f"{n-bad}/{n} page-and-width combinations passed")
asyncio.run(main())
