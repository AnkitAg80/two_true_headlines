import type { ReactNode } from "react";
import { showsGameChrome, showsStars, type Page } from "./surfaces";

export function Shell({ page, children }: { page: Page; children: ReactNode }) {
  return (
    <>
      <a className="skip" href="#desk">Skip to the desk</a>
      <header className="mast">
        <p className="stamp" data-hypothetical="true">HYPOTHETICAL</p>
        <p className="brand">Two True Headlines</p>
        <p className="tag">A copy desk for tables that disagree with their totals.</p>
      </header>
      <main
        id="desk"
        data-surface={page}
        data-game-chrome={showsGameChrome(page) ? "yes" : "no"}
        data-stars={showsStars(page) ? "yes" : "no"}
      >
        {children}
      </main>
    </>
  );
}
