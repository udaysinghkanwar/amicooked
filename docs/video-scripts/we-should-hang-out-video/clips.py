"""Writes caption and end-card clips into index.html. Narration text and start times live in vo.json."""
import json,os,sys
P=os.path.dirname(os.path.abspath(__file__)); V=json.load(open(P+'/vo.json')); out=[];tw=[]; n=0
for v in V:
    if not v.get('cap'): continue
    ch=v['cap'].split('|'); w=[len(c.replace(' ',''))+1.6 for c in ch]; s=v['t']; L=v['d']-.08
    for i,c in enumerate(ch):
        d=L*w[i]/sum(w); e=s+d+(.22 if i==len(ch)-1 else 0); n+=1
        out.append(f'<div class="clip cap {v.get("cls","")}" id="cap-{n:02d}" data-start="{s:.3f}" data-duration="{e-s:.3f}" data-track-index="10" data-track-kind="captions"><span>{c}</span></div>'); tw.append(f'tl.fromTo("#cap-{n:02d} span",{{scale:.82}},{{scale:1,duration:.14,ease:"back.out(2.2)"}},{s:.3f});'); s+=d
def card(i,s,d,lines,cls):
    out.append(f'<div class="clip card {cls}" id="{i}" data-start="{s}" data-duration="{d}" data-track-index="11">'+''.join(f'<span id="{i}-{k}">{l}</span>' for k,l in enumerate(lines))+'</div>')
    for k,_ in enumerate(lines): tw.append(f'tl.fromTo("#{i}-{k}",{{opacity:0,y:26}},{{opacity:1,y:0,duration:.32,ease:"power3.out"}},{s+.05+k*.17:.2f});')
card('end-send',62,2.5,['send this to someone','you want to see','this break'],'')
card('end-show',64.5,3.5,['then show up','at their house','<em>unannounced</em>'],'')
css=''.join(f'@font-face{{font-family:Nunito;font-weight:{w};src:url("assets/fonts/nunito-latin-{w}-normal.woff2") format("woff2")}}' for w in(700,800,900))
css+='*{margin:0;box-sizing:border-box}body{background:#101a38}#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nunito,sans-serif}#stage,#white{position:absolute;left:0;top:0;width:1080px;height:1920px}#white{background:#fffaf0;opacity:0}.cap{position:absolute;left:60px;top:1390px;width:960px;height:120px;text-align:center;z-index:5}.cap.low{top:1500px}.cap span{display:inline-block;font-weight:900;font-size:86px;line-height:120px;color:#fff;white-space:nowrap;-webkit-text-stroke:18px #131a30;paint-order:stroke fill;text-shadow:0 7px 0 #131a30}.card{position:absolute;left:70px;top:262px;width:940px;text-align:center;z-index:6}.card span{display:block;font-weight:900;font-size:82px;line-height:98px;color:#fff;-webkit-text-stroke:18px #131a30;paint-order:stroke fill;text-shadow:0 7px 0 #131a30}.card em{font-style:normal;color:#ffd24a}'
aud=''.join(f'<audio id="{a}" src="assets/audio/{a}.m4a" data-start="0" data-duration="68" data-track-index="{20+i}" data-volume="1"></audio>' for i,a in enumerate(['voice','music','effects']))
open(P+'/index.html','w').write(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>We Should Hang Out</title><meta name="viewport" content="width=1080, height=1920"><script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>{css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="68" data-width="1080" data-height="1920">
<canvas id="stage" width="1080" height="1920"></canvas><div id="white"></div>
{chr(10).join(out)}
{aud}
</div>
<script src="assets/film.js"></script>
<script>const tl=gsap.timeline({{paused:true}});
{chr(10).join(tw)}
tl.to({{}},{{duration:.01}},67.99);window.__timelines=window.__timelines||{{}};window.__timelines["main"]=tl;</script></body></html>''')
