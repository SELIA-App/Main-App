interface Badge {
  code: string;
  name: string;
  role: string;
  eventName: string;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/**
 * Opens a print-only window with a single participant badge and triggers the
 * browser print dialog. A separate window keeps the app DOM untouched and lets
 * the operator pick the badge printer / paper size.
 */
export function printBadge(badge: Badge): void {
  const w = window.open("", "_blank", "width=420,height=620");
  if (!w) return;
  w.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Badge ${esc(badge.code)}</title>
<style>
  * { margin: 0; box-sizing: border-box; font-family: system-ui, sans-serif; }
  body { display: flex; align-items: center; justify-content: center; padding: 24px; }
  .badge {
    width: 320px; border: 2px solid #1e3a8a; border-radius: 16px;
    padding: 28px 24px; text-align: center;
  }
  .event { font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: #64748b; }
  .name { margin-top: 18px; font-size: 26px; font-weight: 800; line-height: 1.15; }
  .role { margin-top: 6px; font-size: 14px; color: #475569; }
  .code { margin-top: 22px; font-size: 52px; font-weight: 800; letter-spacing: .08em; color: #1e3a8a; }
  @media print { @page { margin: 0; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="badge">
    <div class="event">${esc(badge.eventName)}</div>
    <div class="name">${esc(badge.name)}</div>
    <div class="role">${esc(badge.role)}</div>
    <div class="code">${esc(badge.code)}</div>
  </div>
  <script>
    window.onload = function () { window.print(); window.onafterprint = function () { window.close(); }; };
  </script>
</body>
</html>`);
  w.document.close();
}
