import { useEffect, useRef, useState, type ReactNode } from "react";

export function Printer() {
  return (
    <svg className="printer" viewBox="0 0 188 129" aria-hidden="true" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
      <g strokeWidth="2">
        <circle fill="#ffd05a" cx="103" cy="69" r="57" />
        <path d="M14 36h32M1 46h48M23 57h19m115-29 14-12m-10 24 22-5m-19 19 17 4" />
      </g>
      <path fill="#9a2a2a" d="M40 41h101l17 19v43H56L40 91z"/>
      <path fill="#fffdf6" d="M63 50 52 7h77l10 43z" />
      <path d="m62 16 56 0m-54 7h56m-52 8h37" />
      <rect x="34" y="50" width="112" height="51" rx="6" fill="#b3332c" />
      <rect x="43" y="57" width="94" height="33" rx="3" fill="#ffd05a" />
      <circle fill="currentColor" cx="125" cy="65" r="3"/>
      <path strokeWidth="7" strokeLinecap="round" d="M54 78h73" />
      <g className="rolling">
        <path fill="#fffdf6" d="M60 79h62q-3 22-19 41H23q26-13 37-41Z"/>
        <path strokeWidth="6" d="M65 88h47" />
        <path d="M60 96h28m-34 7h29m-36 7h30" />
        <path fill="#b3332c" d="M96 95h13l-9 15H86z"/>
      </g>
      <path d="M8 120h12m94 0h49m-37-8h30" strokeWidth="2"/>
    </svg>
  );
}

export function PrintedLine({ text }: { text: string }) {
  const line = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = line.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const type = (now: number) => {
      const n = Math.min(text.length, Math.floor((now - start) / 13));
      el.textContent = text.slice(0, n);
      if (n < text.length) frame = requestAnimationFrame(type);
    };
    frame = requestAnimationFrame(type);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return <span className="print-line"><span>{text}</span><span aria-hidden="true" ref={line}>{text}</span></span>;
}

export function Awards({ count }: { count: number }) {
  return <div className="awards" aria-hidden="true">
    {[0, 1, 2].map(i => <span key={i} className={i < count ? "won" : ""}>★</span>)}
    {count === 3 && Array.from({ length: 24 }, (_, i) =>
      <i key={i} style={{ rotate: i * 15 + "deg", animationDelay: 460 + (i % 5) * 42 + "ms" }} />)}
  </div>;
}

export function FilingSheet({ children, close, count }: { children: ReactNode; close: boolean; count: number }) {
  const [mobile, setMobile] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const mq = matchMedia("(max-width: 980px)");
    const check = () => setMobile(mq.matches);
    check();
    mq.addEventListener("change", check);
    return () => mq.removeEventListener("change", check);
  }, []);
  useEffect(() => {
    if (close) dialog.current?.close();
  }, [close]);
  if (!mobile) return children;
  return <>
    {!close && <button className="primary file-fab" onClick={() => dialog.current?.showModal()}>File story · {count}/4 ↑</button>}
    <dialog className="drawer file-sheet" ref={dialog} aria-label="File your headline">
      <button type="button" className="quiet" onClick={() => dialog.current?.close()}>↓ Back to table</button>
      {children}
    </dialog>
  </>;
}

export function HintDrawer({ hint, request, busy }: { hint: string | null; request: () => void; busy: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" disabled={busy} onClick={() => {
      dialog.current?.showModal();
      if (!hint) request();
    }}>Show a hint</button>
    <dialog className="drawer" ref={dialog} aria-label="Editor’s hint">
      <p className="kicker">From the editor</p>
      <Printer />
      <p className="hint" aria-live="polite">{hint ?? (busy ? "Fetching hint…" : "No hint available.")}</p>
      <div className="row">
        <button type="button" onClick={() => dialog.current?.close()}>Back to story</button>
        <button type="button" disabled={busy} onClick={request}>Next hint</button>
      </div>
    </dialog>
  </>;
}
