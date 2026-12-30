// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
//
// Tokens are scoped to the ground they sit on: :root carries the dark chrome
// ground; .ss-tool — the light paper panel the tool lives on — carries its own
// paper ground, paper ink and accent inks, so an ink token is never defined on
// a ground it cannot read against.
export const recipeStyles: string = `
:root{--background:#17191D;--surface:#20242B;--surface-alt:#262B33;--text:#E9ECEF;--muted:#A3A9B3;--line:#3A3F47;--accent:#C2185B;--accent-deep:#A0134C;--accent-press:#8A1040;--radius:8px}
body{background:var(--background);color:var(--text);font-family:'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif;font-size:17px;line-height:1.75}
h1,h2,h3{font-family:'Noto Serif SC','Songti SC',serif;font-weight:600;letter-spacing:0;text-transform:none}
.ss-header{background:var(--surface)}
.ss-tool{--paper:#E9ECEF;--paper-ink:#17191D;--accent-faint:#E7C3D0;--accent-ink:#5C0F2C;background:var(--paper);color:var(--paper-ink);border-radius:14px;padding:22px;box-shadow:none}
.ss-pin{position:absolute;top:-12px;right:28px;background:var(--accent);color:#fff;font-size:13px;line-height:1;padding:8px 14px;border-radius:999px}
.ss-pin::before{content:"";position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:8px;height:8px;border-radius:50%;background:var(--accent-press)}
.ss-tool textarea,.ss-tool select,.ss-tool input{background:#fff;border:1.5px solid #5B6068;border-radius:var(--radius);font:inherit;color:var(--paper-ink);min-height:48px}
.ss-tool textarea:hover,.ss-tool select:hover,.ss-tool input:hover{border-color:var(--accent)}
.ss-tool textarea:focus-visible,.ss-tool select:focus-visible,.ss-tool input:focus-visible{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-faint)}
.ss-tool select{appearance:none;background:#fff no-repeat right 12px center;padding-right:36px}
button.ss-primary{min-height:52px;background:var(--accent);color:#fff;border:none;border-radius:var(--radius);font:inherit;font-weight:700}
button.ss-primary:hover{background:var(--accent-deep)}
button.ss-primary:active{background:var(--accent-press)}
button.ss-primary:focus-visible{outline:3px solid #fff;outline-offset:2px}
.ss-tool button.ss-primary:focus-visible{outline-color:var(--paper-ink)}
.ss-tool[data-state=ready] button.ss-primary{background:var(--accent-faint);color:var(--accent-ink);border:1.5px solid var(--accent);cursor:not-allowed}
.ss-tool[data-state=ready] button.ss-primary:hover{background:#DCB3C4}
.ss-tool[data-state=ready] button.ss-primary:active{background:#CF9FB3}
button.ss-secondary{min-height:48px;background:transparent;color:var(--text);border:1.5px solid var(--line);border-radius:var(--radius);font:inherit}
button.ss-secondary:hover{border-color:var(--muted);background:var(--surface-alt)}
.ss-sketch-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.ss-sketch{background:#fff;border:1.5px solid #D4D9DF;border-radius:8px;padding:8px}
.ss-tool .ss-sketch a{color:var(--accent-ink);text-decoration:underline}
.ss-tool .ss-sketch a:hover{color:var(--accent)}
.ss-progress-track{height:8px;background:#D4D9DF;border-radius:4px}
.ss-progress-fill{height:100%;background:var(--accent);border-radius:4px}
/* Sections take the frame's own rhythm (frame.css: .ss-section{padding-block:var(--ss-section)});
   no inline padding of our own, so every section sits on the same content line as the hero and footer. */
.ss-footer{background:var(--surface)}
body{overflow-wrap:anywhere}
small,.ss-smallprint{font-size:14px}
@media (prefers-reduced-motion: reduce){*{animation-duration:0.01ms !important;transition-duration:0.01ms !important}}
`;
