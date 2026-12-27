import React from 'react'; import {createRoot} from 'react-dom/client';
const VOID=new Set(['input','img','br','path','line','rect']);
function parse(s){const root={k:[]};const st=[root];const re=/<!--[\s\S]*?-->|<(\/)?([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/)?>|([^<]+)/g;let m;const dec=t=>t.replace(/&amp;/g,'&').replace(/&nbsp;/g,'\u00a0');
 while(m=re.exec(s)){if(m[5]!==undefined){if(m[5].trim()||/^ +$/.test(m[5]))st[st.length-1].k.push(dec(m[5]).replace(/\s+/g,' '));}else if(m[2]){if(m[1]){while(st.length>1){const n=st.pop();if(n.t===m[2])break;}}else{const a={};(m[3].match(/[\w:-]+(?:="[^"]*")?/g)||[]).forEach(x=>{const i=x.indexOf('=');a[i<0?x:x.slice(0,i)]=i<0?true:dec(x.slice(i+2,-1))});const n={t:m[2],a,k:[]};st[st.length-1].k.push(n);if(!m[4]&&!(m[2]==='input'||m[2]==='img'))st.push(n);}}}return root.k}
const get=(p,sc)=>{p=p.trim();if(p==='true')return true;if(p==='false')return false;let v=sc;for(const q of p.split('.')){if(v==null)return undefined;v=v[q]}return v};
const sub=(s,sc)=>{const w=/^\{\{([^}]*)\}\}$/.exec(s);if(w)return get(w[1],sc);return s.replace(/\{\{([^}]*)\}\}/g,(_,p)=>{const v=get(p,sc);if(v===undefined)window.MISS[p.trim()]=1;return v??''})};
const cam=x=>x.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
const css=s=>{const o={};String(s).split(';').forEach(d=>{const i=d.indexOf(':');if(i>0){const k=d.slice(0,i).trim();o[k.startsWith('--')?k:cam(k)]=d.slice(i+1).trim()}});return o};
function draw(ns,sc,key=''){return ns.map((n,i)=>{const K=key+i;if(typeof n==='string')return sub(n,sc);if(n.t==='helmet')return null;
 if(n.t==='sc-if')return get(n.a.value.slice(2,-2),sc)?React.createElement(React.Fragment,{key:K},...draw(n.k,sc,K)):null;
 if(n.t==='sc-for'){const l=get(n.a.list.slice(2,-2),sc);if(l===undefined)window.MISS['list '+n.a.list]=1;return React.createElement(React.Fragment,{key:K},(l||[]).map((it,j)=>React.createElement(React.Fragment,{key:j},...draw(n.k,{...sc,[n.a.as]:it},K))))}
 const p={key:K};for(const a in n.a){let v=n.a[a]===true?true:sub(n.a[a],sc);if(a==='style')p.style=css(v);else if(a==='class')p.className=v;else if(a==='ref')p.ref=v;else if(a.startsWith('on')||a.startsWith('aria-'))p[a]=v;else p[a==='maxlength'?'maxLength':a==='inputmode'?'inputMode':a==='autocomplete'?'autoComplete':a==='viewBox'?a:cam(a)]=v}
 return React.createElement(n.t,p,...(n.k.length?draw(n.k,sc,K):[]))})}
window.MISS={};
fetch('/app.html').then(r=>r.text()).then(src=>{
 const tpl=/<x-dc>([\s\S]*)<\/x-dc>/.exec(src)[1],code=/data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(src)[1];
 const st=document.createElement('style');st.textContent=/<style>([\s\S]*?)<\/style>/.exec(tpl)[1];document.head.append(st);
 const ast=parse(tpl.replace(/<helmet>[\s\S]*?<\/helmet>/,''));
 class DCLogic extends React.Component{render(){return React.createElement(React.Fragment,null,...draw(ast,this.renderVals()))}}
 const C=new Function('DCLogic',code+';return Component')(DCLogic);createRoot(document.getElementById('r')).render(React.createElement(C,{ref:x=>{window.app=x},start:new URLSearchParams(location.search).get('s')||'home'}));
});
