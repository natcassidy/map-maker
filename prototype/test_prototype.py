"""Click through the prototype like a user would. Prints PASS or FAIL per check; screenshots go in test-screens/.
  pip install playwright && playwright install chromium
  python3 test_prototype.py [path-to-chrome]"""
import os, sys, threading
from playwright.sync_api import sync_playwright
from run import serve, HERE

CHROME = sys.argv[1] if len(sys.argv) > 1 else None
SHOTS = os.path.join(HERE, "test-screens"); os.makedirs(SHOTS, exist_ok=True)
srv = serve(8130); threading.Thread(target=srv.serve_forever, daemon=True).start()
def ok(n,c,x=''):print(('PASS ' if c else 'FAIL ')+n,x)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch();pg=b.new_page(viewport={'width':1440,'height':900})
    pg.on('pageerror',lambda e:print('ERR',str(e)[:200],(e.stack or '')[:500]));pg.on('console',lambda m:print('CON',m.text[:260]) if m.type=='error' and '404' not in m.text else None)
    S=lambda e:pg.evaluate('()=>{const S=app.state;return '+e+'}')
    shot=lambda n:pg.screenshot(path=os.path.join(SHOTS,n+'.png'))
    pg.goto('http://127.0.0.1:8130/');pg.wait_for_timeout(9500);shot('1home');print('home h',pg.evaluate('document.documentElement.scrollHeight'))
    pg.click('text=Or start with an empty map');pg.wait_for_timeout(1200);shot('2empty')
    bb=pg.query_selector('canvas[aria-label^="Your map"]').bounding_box();print('map',bb)
    X=lambda x,y:(bb['x']+x/1280*bb['width'],bb['y']+y/720*bb['height'])
    P=lambda lo,la:X(*pg.evaluate("([a,b])=>MapCore.project(app.refs_.stage,app.cam,a,b)",[lo,la])[:2])
    # pan + wheel
    pg.mouse.move(*X(700,360));pg.mouse.down();pg.mouse.move(*X(600,330));pg.mouse.move(*X(420,300));pg.mouse.up();pg.wait_for_timeout(400);ok('pan shows choices',pg.is_visible('text=Go back'));shot('3pan')
    pg.mouse.move(*X(640,360))
    for _ in range(8): pg.mouse.wheel(0,-60);pg.wait_for_timeout(60)
    pg.wait_for_timeout(300);ok('wheel zooms',S('S.free.deg')<60,S('S.free.deg'));pg.evaluate('()=>app.setState({free:{lon:56,lat:20,deg:64}})');pg.wait_for_timeout(300);pg.click('button:has-text("Start from here")');pg.wait_for_timeout(300);ok('start view set',S('!S.free&&S.shots.length===1'))
    # route
    pg.click('nav >> text=Route');pg.wait_for_timeout(300);shot('4route0');print('cam',S('app.cam'))
    pts=[(72.8,18.9),(58,13.8),(47,12.1),(43.3,12.6)]
    for q in pts:
        a=P(*q);pg.mouse.move(*a);pg.wait_for_timeout(80);pg.mouse.click(*a);pg.wait_for_timeout(420)
    ok('snaps to Mumbai',S('S.draft.names[0]')=='Mumbai',S('JSON.stringify(S.draft.names)'));pg.mouse.move(*P(39.2,19.5));pg.wait_for_timeout(200);shot('5draft')
    pg.click('text=Undo point');pg.wait_for_timeout(200);ok('undo point',S('S.draft.pts.length')==3)
    for q in [(43.3,12.6),(38.6,20)]:
        a=P(*q);pg.mouse.click(*a);pg.wait_for_timeout(420)
    a=P(34.2,27.2);pg.mouse.click(*a);pg.wait_for_timeout(120);pg.mouse.click(*a);pg.wait_for_timeout(600);ok('double-click finishes',S('!S.draft&&S.mark>0'),S('S.shots.map(s=>s.name+":"+s.marks.map(m=>m.name)).join(" | ")'))
    pg.wait_for_timeout(6500);shot('6routed')
    pg.click('button[aria-label="Ship"]');pg.wait_for_timeout(1500);shot('7ship');pg.wait_for_timeout(5000);ok('ship set',S('app.cur().rider')=='ship')
    n=S('app.cur().pts.length');q=pg.evaluate("()=>{const T=MapCore.trace(app.refs_.stage,app.cam,app.cur());return T[24]}");pg.mouse.move(*X(q[0],q[1]));pg.wait_for_timeout(150);shot('8hoverline');pg.mouse.down();pg.mouse.move(*X(q[0]+10,q[1]+20));pg.mouse.move(*X(q[0]+20,q[1]+60));pg.mouse.up();pg.wait_for_timeout(400);ok('drag line adds bend',S('app.cur().pts.length')==n+1)
    e=S('app.cur().pts[app.cur().pts.length-1]');pg.mouse.move(*P(*e));pg.mouse.down();a=P(31.2,30);pg.mouse.move(a[0]+30,a[1]+30);pg.mouse.move(*a);pg.mouse.up();pg.wait_for_timeout(400);ok('drag end to Cairo',S('app.cur().names.slice(-1)[0]')=='Cairo',S('app.cur().name'))
    e=S('app.cur().pts[3]');pg.mouse.click(*P(*e));pg.wait_for_timeout(200);k=pg.locator('input[placeholder="Name this stop"]');ok('click dot offers name',k.count()==1)
    if k.count(): k.fill('Oman')
    pg.wait_for_timeout(300);shot('9stops')
    pg.fill('input[aria-label="Where it ends"]','Istanbul');pg.wait_for_timeout(500);ok('type end moves it',abs(S('app.cur().pts.slice(-1)[0][1]')-41)<.1);shot('10typed')
    # markers
    pg.click('nav >> text=Marker');pg.wait_for_timeout(200);pg.click('button[aria-label="Battle"]');a=P(44.4,33.3);pg.mouse.move(*a);pg.wait_for_timeout(150);shot('11marker');pg.mouse.click(*a);pg.wait_for_timeout(200);pg.keyboard.type('Baghdad 1258');pg.wait_for_timeout(1800);ok('marker placed, typed',S('app.cur().text')=='Baghdad 1258',S('app.cur().icon'));shot('12placed')
    pg.click('button:has-text("Large")');pg.set_input_files('input[type=file]',os.path.join(HERE,'assets','look-news.jpg'));pg.wait_for_timeout(700);ok('own image',S('!!app.cur().img'));shot('13img')
    # highlight tool
    pg.click('nav >> text=Highlight');pg.wait_for_timeout(150);pg.mouse.click(*P(45,24));pg.wait_for_timeout(2200);pg.mouse.click(*P(54,32.5));pg.wait_for_timeout(2200);ok('two highlights',S('S.shots[S.sel].marks.filter(m=>m.kind==="hl").length')==2);pg.mouse.click(*P(54,32.5));pg.wait_for_timeout(400);ok('click again removes',S('S.shots[S.sel].marks.filter(m=>m.kind==="hl").length')==1);shot('14hl')
    # pan shot
    pg.keyboard.press('Escape');pg.wait_for_timeout(150);nS=S('S.shots.length');pg.mouse.move(*X(900,600));pg.mouse.down();pg.mouse.move(*X(700,500));pg.mouse.move(*X(420,330));pg.mouse.up();pg.wait_for_timeout(300);shot('15pan2');pg.click('button:has-text("Pan to here")');pg.wait_for_timeout(5500);ok('pan becomes shot',S('S.shots.length')==nS+1,S('S.shots.map((s,i)=>MapCore.motion(S.shots[i-1],s)+">"+s.name).join(" ")'));shot('16shots')
    # click menu
    pg.mouse.click(*X(640,420));pg.wait_for_timeout(300);print('menu',pg.eval_on_selector_all('[role=menuitem]','e=>e.map(x=>x.textContent).join("|")'));shot('17menu');pg.click('[role=menuitem]:has-text("Start a route here")');pg.wait_for_timeout(200);ok('menu starts route',S('S.draft&&S.draft.pts.length')==1);pg.keyboard.press('Escape');pg.wait_for_timeout(200);ok('escape cancels',S('!S.draft&&S.tool==="move"'))
    pg.keyboard.press('Control+z');pg.wait_for_timeout(300);ok('ctrl z',S('S.shots.length')==nS)
    pg.click('text=Play >> nth=0');pg.wait_for_timeout(1500);ok('plays',S('S.playing'));pg.wait_for_timeout(int(S('MapCore.total(S.shots)')*1000)+2500);ok('ends',not S('S.playing'))
    print('edit h',pg.evaluate('document.documentElement.scrollHeight'))
    pg.click('button:has-text("My maps")');pg.wait_for_timeout(1500);ok('saved',S('S.extra.length')==1);shot('18home')
    print('MISSING',pg.evaluate('Object.keys(MISS)'))
