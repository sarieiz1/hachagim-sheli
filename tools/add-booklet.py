#!/usr/bin/env python3
"""הוספת חוברת חג לאתר "החגים שלי".

שימוש:
  python3 tools/add-booklet.py קובץ.pdf --slug sukkot-5788 --title "חוברת סוכות לכל המשפחה" \
      --credit "שרי אייזנבך" --holiday "סוכות תשפ״ח"

מה הסקריפט עושה (קובץ ה-PDF המקורי מועתק כמות שהוא, בלי דחיסה):
  booklets/<slug>/booklet.pdf       העתק זהה בייט-בייט של הקובץ המקורי (להורדה ולהדפסה)
  booklets/<slug>/cover.webp        תמונת השער (1x)      cover-640.webp  גרסה קטנה לנייד
  booklets/<slug>/page-N.webp       עמודי החוברת לעיון (ברזולוציה של התמונות המקוריות)
  booklets/<slug>/index.html        עמוד העיון
ובסוף מודפס קטע ה-HTML של הכרטיס להדבקה בעמוד הבית (בתוך <div class="booklets">).
דרישות: pdftoppm ו-pdfinfo (poppler) ו-Pillow.
"""
import argparse, html, os, re, shutil, subprocess, sys, tempfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGIN = "https://sarieiz1.github.io/hachagim-sheli"


def run(*cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--slug", required=True, help="שם התיקייה, אותיות לטיניות קטנות ומקפים, למשל sukkot-5788")
    ap.add_argument("--title", required=True, help="הכותרת המוצגת, למשל: חוברת חנוכה לכל המשפחה")
    ap.add_argument("--holiday", required=True, help="החג והשנה, למשל: חנוכה תשפ״ז")
    ap.add_argument("--credit", required=True, help="שם היוצרת, מופיע בכרטיס ובעמוד העיון")
    ap.add_argument("--desc", default="", help="תיאור קצר לכרטיס (ברירת מחדל: מספר העמודים בלבד)")
    ap.add_argument("--filename", default="", help="שם הקובץ שיורד למשתמש, ללא סיומת, באותיות לטיניות בלבד (שמות בעברית נשברים בהורדה)")
    ap.add_argument("--dpi", type=int, default=130, help="רזולוציית הרינדור של העמודים")
    ap.add_argument("--quality", type=int, default=86, help="איכות WebP")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", a.slug):
        sys.exit("slug חייב להיות באותיות לטיניות קטנות, ספרות ומקפים")

    out = os.path.join(ROOT, "booklets", a.slug)
    if os.path.exists(out):
        sys.exit(f"התיקייה {out} כבר קיימת. מחקו אותה ידנית אם רוצים ליצור מחדש.")
    pages = int(re.search(r"Pages:\s+(\d+)", run("pdfinfo", a.pdf)).group(1))
    size_mb = os.path.getsize(a.pdf) / 1048576
    os.makedirs(out)
    shutil.copyfile(a.pdf, os.path.join(out, "booklet.pdf"))

    with tempfile.TemporaryDirectory() as tmp:
        run("pdftoppm", "-r", str(a.dpi), "-png", a.pdf, os.path.join(tmp, "p"))
        files = sorted(f for f in os.listdir(tmp) if f.endswith(".png"))
        assert len(files) == pages, (len(files), pages)
        for i, f in enumerate(files, 1):
            im = Image.open(os.path.join(tmp, f)).convert("RGB")
            im.save(os.path.join(out, f"page-{i}.webp"), "WEBP", quality=a.quality, method=6)
            if i == 1:
                im.save(os.path.join(out, "cover.webp"), "WEBP", quality=a.quality, method=6)
                small = im.resize((640, round(640 * im.height / im.width)), Image.LANCZOS)
                small.save(os.path.join(out, "cover-640.webp"), "WEBP", quality=a.quality, method=6)
                cw, ch = im.size
            if i == 2:
                pw, ph = im.size
    # גודל התמונות נקבע לפי העמוד הראשון והשני כדי לשמור על יחס תצוגה נכון (מניעת קפיצות בטעינה)
    dl = (a.filename or f"hachagim-sheli-{a.slug}") + ".pdf"
    T = html.escape
    nav = "".join(f'<a href="#page-{i}">{i}</a>' for i in range(1, pages + 1))
    figs = "".join(
        f'''    <figure class="bk-page" id="page-{i}">
      <img src="page-{i}.webp" width="{cw if i == 1 else pw}" height="{ch if i == 1 else ph}" alt="עמוד {i} מתוך {pages} בחוברת" {'fetchpriority="high"' if i == 1 else 'loading="lazy" decoding="async"'}>
      <figcaption>עמוד {i} מתוך {pages}</figcaption>
    </figure>
''' for i in range(1, pages + 1))
    page = f'''<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{T(a.title)} – החגים שלי</title>
<meta name="description" content="{T(a.title)} ({T(a.holiday)}): {pages} עמודים לעיון באתר ולהורדה בקובץ PDF להדפסה. יוצרת: {T(a.credit)}.">
<meta name="theme-color" content="#06303a">
<meta property="og:type" content="website">
<meta property="og:locale" content="he_IL">
<meta property="og:title" content="{T(a.title)} – החגים שלי">
<meta property="og:image" content="{ORIGIN}/booklets/{a.slug}/cover.webp">
<link rel="icon" href="../../favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../../assets/img/apple-touch-icon.png">
<link rel="stylesheet" href="../../assets/css/site.css">
<link rel="stylesheet" href="../../assets/css/booklet.css">
<script data-goatcounter="https://sarieiz.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</head>
<body>
<a class="skip" href="#main">דלגו לתוכן</a>
<header class="site-head site-head--compact">
  <a class="brand" href="../../" aria-label="החגים שלי – לעמוד הראשי"><img src="../../assets/img/logo-640.webp" width="640" height="220" alt="החגים שלי"></a>
</header>

<main id="main" class="wrap">
  <nav class="crumbs" aria-label="מיקום באתר"><a href="../../">{T(a.holiday)}</a><span class="sep" aria-hidden="true">‹</span><span>{T(a.title)}</span></nav>

  <div class="page-title">
    <h1>{T(a.title)}</h1>
    <p class="ribbon ribbon--teal" style="margin-top:12px">{T(a.holiday)}</p>
  </div>

  <div class="bk-bar">
    <a class="btn btn--gold" href="booklet.pdf" download="{T(dl)}">הורדת החוברת להדפסה</a>
    <span class="bk-meta"><bdi>קובץ PDF</bdi> · <bdi>{pages} עמודים</bdi> · <bdi>A4</bdi> · <bdi>{size_mb:.0f}MB</bdi></span>
  </div>
  <nav class="bk-nav" aria-label="מעבר בין עמודי החוברת"><span>עמודים:</span>{nav}</nav>

  <section class="bk-pages" aria-label="עמודי החוברת">
{figs}  </section>

  <div class="bk-bar bk-bar--end">
    <a class="btn btn--gold" href="booklet.pdf" download="{T(dl)}">הורדת החוברת להדפסה</a>
    <a class="bk-link" href="booklet.pdf" target="_blank" rel="noopener">פתיחת קובץ ה-PDF המקורי בלשונית חדשה</a>
  </div>
  <p class="bk-credit">יוצרת: {T(a.credit)} · כל הזכויות שמורות</p>
</main>

<footer class="site-foot">
  <p><a href="../../">חזרה לעמוד הראשי</a></p>
  <p>האתר פתוח לכולם, ללא פרסומות, ללא הרשמה וללא איסוף פרטים אישיים.</p>
</footer>
</body>
</html>
'''
    with open(os.path.join(out, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)

    desc = a.desc or f"{pages} עמודים לעיון ולהדפסה."
    card = f'''      <article class="booklet" aria-labelledby="bk-{a.slug}-h">
        <a class="booklet-cover" href="booklets/{a.slug}/" aria-label="עיון ב{T(a.title)}">
          <img src="booklets/{a.slug}/cover-640.webp" srcset="booklets/{a.slug}/cover-640.webp 640w, booklets/{a.slug}/cover.webp {cw}w" sizes="(max-width:700px) 62vw, 300px" width="{cw}" height="{ch}" alt="עמוד השער של {T(a.title)} – {T(a.holiday)}" loading="lazy" decoding="async">
        </a>
        <div class="booklet-body">
          <p class="booklet-kicker">חוברת להדפסה · {T(a.holiday)}</p>
          <h3 id="bk-{a.slug}-h">{T(a.title)}</h3>
          <p class="booklet-desc">{T(desc)}</p>
          <p class="booklet-credit">יוצרת: {T(a.credit)}</p>
          <div class="booklet-actions">
            <a class="btn btn--gold" href="booklets/{a.slug}/booklet.pdf" download="{T(dl)}">הורדת החוברת להדפסה</a>
            <a class="btn" href="booklets/{a.slug}/">עיון בחוברת</a>
          </div>
          <p class="booklet-meta"><bdi>קובץ PDF</bdi> · <bdi>{pages} עמודים</bdi> · <bdi>A4</bdi> · <bdi>{size_mb:.0f}MB</bdi></p>
        </div>
      </article>'''
    print(f"נוצרה התיקייה {out}\n\nקטע להדבקה בעמוד הבית (בתוך <div class=\"booklets\">):\n\n{card}")


if __name__ == "__main__":
    main()
