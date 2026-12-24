import asyncio,sys
from playwright.async_api import async_playwright
Q=sys.argv[1] if len(sys.argv)>1 else '?auto=1&gx=1'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        errs=[]
        ctx=await b.new_context(viewport={'width':1280,'height':720});pg=await ctx.new_page()
        pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
        pg.on('console',lambda m:errs.append(m.type+': '+m.text) if m.type in('error','warning') else None)
        await pg.goto('file:///home/claude/football/index.html'+Q);await pg.wait_for_timeout(1500)
        print('gx ok',await pg.evaluate("__dbg.GX.ok"),'scale',await pg.evaluate("__dbg.GX.scale"))
        for cond in ['night','day','rain']:
            await pg.click(f'#condSeg button[data-v={cond}]');await pg.click('#playBtn');await pg.wait_for_timeout(6000)
            await pg.screenshot(path=f'shots/g_{cond}.png')
            print(cond,'fps',round(await pg.evaluate("__dbg.fps"),1))
            await pg.keyboard.press('Escape');await pg.wait_for_timeout(300);await pg.click('#quitBtn');await pg.wait_for_timeout(500)
        await ctx.close()
        print('\n'.join(errs[:12]) or 'no errors')
        await b.close()
asyncio.run(main())
