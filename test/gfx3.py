import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        ctx=await b.new_context(viewport={'width':1280,'height':720});pg=await ctx.new_page()
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file:///home/claude/football/index.html?auto=1&gx=1');await pg.wait_for_timeout(1000)
        for cond in ['day','night']:
            await pg.click(f'#condSeg button[data-v={cond}]');await pg.click('#playBtn');await pg.wait_for_timeout(1200);await pg.keyboard.press('ArrowDown')
            await pg.evaluate("window.__pin=setInterval(()=>{const b=__dbg.M.ball;b.x=30;b.z=31;b.y=.11;b.vx=b.vz=b.vy=0},10)")
            await pg.wait_for_timeout(3500);await pg.screenshot(path=f'shots/s_{cond}.png')
            await pg.evaluate("clearInterval(window.__pin)")
            await pg.keyboard.press('Escape');await pg.wait_for_timeout(300);await pg.click('#quitBtn');await pg.wait_for_timeout(400)
        print(errs or 'no errors');await b.close()
asyncio.run(main())
