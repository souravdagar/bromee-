import asyncio, json, os
HERE=os.path.dirname(os.path.abspath(__file__))
SITE="file://"+os.path.abspath(os.path.join(HERE,"..","site"))+"/"
SHOTS=os.path.join(HERE,"shots"); os.makedirs(SHOTS, exist_ok=True)
from playwright.async_api import async_playwright

MOCK=open(os.path.join(HERE,"mock-supabase.js")).read()
async def page(b, path, role="customer", loggedout=False, w=1280):
    pg = await b.new_page(viewport={"width":w,"height":900})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type=="error" and "ERR_FAILED" not in m.text and errs.append("console:"+m.text))
    async def route(r):
        u=r.request.url
        if "supabase-js" in u: await r.fulfill(body=MOCK, content_type="application/javascript")
        elif u.startswith("file:"): await r.continue_()
        else: await r.abort()
    await pg.route("**/*", route)
    await pg.add_init_script(f"window.__ROLE={json.dumps(role)};window.__LOGGEDOUT={str(loggedout).lower()};")
    await pg.goto(SITE+path); await pg.wait_for_timeout(400)
    return pg, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1 booking flow
        pg,errs = await page(b,"book.html?service=cook&city=bangalore&shift=full_time_24h")
        checked = await pg.eval_on_selector("input[name=plan]:checked","e=>e.dataset.shift")
        await pg.fill("#bk-line1","12 MG Road"); await pg.fill("#bk-area","Indiranagar")
        await pg.click("#bk-pay"); await pg.wait_for_timeout(500)
        print("BOOK: preselected", checked, "| msg:", await pg.text_content("#bk-msg"), "| calls:", [c.get("table") or c.get("fn") for c in await pg.evaluate("__calls")], "| errors", errs)
        await pg.screenshot(path=SHOTS+"/book.png", full_page=True)
        # 2 bookings page
        pg,errs = await page(b,"bookings.html")
        print("BOOKINGS: cards", await pg.locator(".bk").count(), "| buttons", await pg.locator(".bk [data-act]").all_text_contents(), "| errors", errs)
        await pg.click("[data-act=review]"); await pg.click("label[for$='-5']"); await pg.click(".inline button[type=submit]"); await pg.wait_for_timeout(300)
        print("  review msg:", await pg.text_content(".bk .formmsg"))
        await pg.screenshot(path=SHOTS+"/bookings.png", full_page=True)
        # 3 logged-out redirect
        pg,errs = await page(b,"bookings.html",loggedout=True); await pg.wait_for_timeout(300)
        print("LOGGED OUT ->", pg.url.split("/")[-1])
        # 4 login page
        pg,errs = await page(b,"login.html?next=book.html",loggedout=True)
        await pg.click("#auth-tabs button[data-tab=signup]")
        vis = await pg.is_visible("#signup-form"); tabs = await pg.is_visible("#auth-tabs")
        await pg.fill("#su-name","A"); await pg.fill("#su-email","a@b.com"); await pg.fill("#su-pass","12345678"); await pg.click("#signup-form button[type=submit]"); await pg.wait_for_timeout(200)
        print("LOGIN: signup visible", vis, "tabs visible", tabs, "| msg:", await pg.text_content("#signup-msg"), "| errors", errs)
        await pg.screenshot(path=SHOTS+"/login.png")
        # 5 join
        pg,errs = await page(b,"join.html",loggedout=True)
        await pg.fill("#jw-name","Sunita"); await pg.fill("#jw-phone","9000000000"); await pg.check("#sk-cook"); await pg.check("#lg-hindi")
        open("/tmp/a.jpg","wb").write(b"\xff\xd8\xff"+b"0"*100)
        await pg.set_input_files("#jw-aadhaar","/tmp/a.jpg"); await pg.check("#jw-consent")
        await pg.click("#jw-submit"); await pg.wait_for_timeout(500)
        print("JOIN: msg:", await pg.text_content("#jw-msg"), "| calls:", [list(c.keys())[0]+":"+str(c.get("table") or c.get("upload")) for c in await pg.evaluate("__calls")], "| errors", errs)
        await pg.screenshot(path=SHOTS+"/join.png", full_page=True)
        # 6 admin
        for role in ["customer","admin"]:
            pg,errs = await page(b,"admin.html",role=role)
            print("ADMIN as",role,":", (await pg.text_content("#admin"))[:90].replace("\n"," "), "| errors", errs)
        for t in ["bookings","workers","leads","prices"]:
            await pg.goto(SITE+"admin.html#"+t); await pg.wait_for_timeout(400)
            print("  tab",t,"rows:", await pg.locator("#list .row, #list tr").count(), "| errors", errs)
            if t=="workers":
                await pg.check("[data-f=aadhaar]"); await pg.select_option("[data-f=status]","verified"); await pg.click("[data-save]"); await pg.wait_for_timeout(200)
                print("   verify w/o police ->", await pg.text_content("#list .formmsg"))
            await pg.screenshot(path=SHOTS+f"/admin_{t}.png", full_page=True)
        # 7 home + phone width check of app pages
        for path in ["index.html","book.html","bookings.html","admin.html#bookings","join.html","login.html"]:
            pg,errs = await page(b,path,role="admin",w=375)
            print("375px",path,"scrollWidth",await pg.evaluate("document.documentElement.scrollWidth"),"errors",errs)
        await b.close()
asyncio.run(main())
