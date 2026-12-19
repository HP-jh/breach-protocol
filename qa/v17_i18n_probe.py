import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html'
CHECK="""(cn) => { const out=[]; const seen=new Set();
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null,false); let nd;
 while((nd=w.nextNode())){ const p=nd.parentNode; if(p&&/^(SCRIPT|STYLE|NOSCRIPT|CODE)$/.test(p.tagName)) continue; const v=(nd.nodeValue||'').trim(); if(!v) continue; if(v.length>220) continue; if(p&&p.closest&&p.closest('#bpLangChip')) continue; let bad=false; for(const ch of v){ if(cn.indexOf(ch)>=0){bad=true;break;} } if(bad&&!seen.has(v)){seen.add(v); out.push(v.slice(0,200));} }
 for(const el of document.querySelectorAll('[title],[aria-label],[placeholder]')){ for(const a of ['title','aria-label','placeholder']){ const v=(el.getAttribute(a)||'').trim(); if(v&&v.length<220){ let bad=false; for(const ch of v){ if(cn.indexOf(ch)>=0){bad=true;break;} } if(bad&&!seen.has(v)){seen.add(v); out.push(a+'='+v);} } } }
 return out; }"""
CN='的了们这说时么为对会来样从击战敌响应进还让给并没动队医卫标导弹枪车舰飞陆毁灭层据点军弹药护侦察组织务师级储备输连线态势汇报联络袭击确认轮盘指令烟幕掘壕斩首设伏收拢前哨区块外岛礁洲信标滩头巡航空投清扫冷却伏击齐射走廊隐蔽固守脱离警戒搜索标记预警反扑顶住自动识别最高价值载具集火伤害条令协同部署班组火力组编队推进撤退压制包抄集火领队称其呼号性格背景风格'
for lang in ['en','fr','de']:
  with open_page(L+'?lang='+lang, width=1366, height=820) as pg:
    pg.wait_for_timeout(1800)
    allmiss=[]
    def grab(tag):
      m=pg.evaluate(CHECK, CN); allmiss.extend([f'[{tag}] {x}' for x in m]); print(lang, tag, len(m), flush=True)
    grab('menu')
    pg.evaluate("document.querySelector('[data-action=\"open-settings\"]') && document.querySelector('[data-action=\"open-settings\"]').click()"); pg.wait_for_timeout(300); grab('settings')
    pg.evaluate("document.querySelector('[data-action=\"close-settings\"]') && document.querySelector('[data-action=\"close-settings\"]').click()"); pg.wait_for_timeout(200)
    # open deploy / hub
    pg.evaluate("document.querySelector('[data-action=\"open-deploy\"]') && document.querySelector('[data-action=\"open-deploy\"]').click()"); pg.wait_for_timeout(500); grab('deploy')
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; pr.playerSlot=0; BP.setSquadSize(10); BP.setPlayerSlot(0); })()")
    r=pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})"); pg.wait_for_timeout(500); grab('hud')
    # command wheel
    try:
      pg.evaluate("BP.openCommandWheel()"); pg.wait_for_timeout(350); grab('command')
    except Exception as e: print('wheel err',e)
    # tactical
    try:
      pg.evaluate("BP.closeOverlay && BP.closeOverlay(); __BP.qaOpenTactical()"); pg.wait_for_timeout(450); grab('tactical')
    except Exception as e: print('tac err',e)
    # outer island discovery & chunk toast
    try:
      pg.evaluate("BP.closeOverlay && BP.closeOverlay(); __BP.qaTeleport(228,128)"); pg.wait_for_timeout(650); grab('outer')
    except Exception as e: print('outer err',e)
    # trigger new toasts / order toasts via Director
    try:
      pg.evaluate("BP.G.player.cp=7; BP.G.player.hp=9999; BP.G.player.maxHp=9999; BP.Director.issueCommand('smoke'); BP.Director.issueCommand('fortify'); BP.Director.issueTeamCommand(0,'regroup');")
      pg.wait_for_timeout(400); grab('toasts')
    except Exception as e: print('toast err',e)
    # unique and save
    uniq=[]
    for x in allmiss:
      body=x.split('] ',1)[1]
      if body not in [u.split('] ',1)[1] for u in uniq]: uniq.append(x)
    open(f'{ROOT}/qa/v17_i18n_missing_{lang}.txt','w').write('\n'.join(uniq))
    print(lang, 'TOTAL UNIQUE', len(uniq), flush=True)
    for u in uniq[:40]: print('  ', u, flush=True)
