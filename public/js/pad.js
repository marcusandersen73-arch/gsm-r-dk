// Gul blok til håndskrevne noter (LKF og DFL). Noterne ligger kun i hukommelsen og huskes, til siden genindlæses.
// Når køreplanen er åben, bruges den gule seddel dér i stedet (samme tekst).
import { getNotes, setNotes } from './timetable.js';

const CSS = `
#pad-btn{position:fixed;left:16px;top:12px;z-index:70;font:13px "Segoe UI",Arial,sans-serif;padding:6px 12px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
#pad{position:fixed;left:16px;top:48px;z-index:70;width:230px;box-sizing:border-box;background:#ffe98a;color:#3b3200;padding:14px 16px;transform:rotate(-1.5deg);box-shadow:0 5px 10px #0006;font:17px/1.35 "Segoe Print","Bradley Hand","Comic Sans MS",cursive}
#pad[hidden]{display:none}
#pad b{display:block;font-size:19px;border-bottom:1px solid #3b32004d;margin-bottom:6px}
#pad .pad-t{min-height:150px;max-height:50vh;overflow:auto;outline:none;white-space:pre-wrap;word-break:break-word}
#pad .pad-t:empty:before{content:attr(data-ph);opacity:.45}
body.tt-open #pad,body.tt-open #pad-btn{display:none}`;

export function mountPad() {
  if (document.getElementById('pad')) return;
  const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
  const btn = document.createElement('button'); btn.id = 'pad-btn'; btn.textContent = '✎ Noter';
  const pad = document.createElement('div'); pad.id = 'pad'; pad.hidden = true;
  pad.innerHTML = '<b>Noter</b><div class="pad-t" contenteditable="plaintext-only" spellcheck="false" data-ph="Skriv her..."></div>';
  const t = pad.querySelector('.pad-t');
  btn.onclick = () => { pad.hidden = !pad.hidden; if (!pad.hidden) { t.innerText = getNotes(); t.focus(); } };
  t.addEventListener('input', () => setNotes(t.innerText));
  pad.addEventListener('keydown', (e) => e.stopPropagation()); // tal og piletaster må ikke styre radio/telefon
  addEventListener('notes-sync', () => { if (document.activeElement !== t && !pad.hidden) t.innerText = getNotes(); });
  document.body.append(btn, pad);
}
