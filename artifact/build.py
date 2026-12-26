"""Baut die Claude-Seite: alte App plus die Dateien aus diesem Ordner. Aufruf: python3 build.py [Zielordner]"""
import pathlib, shutil, sys
here = pathlib.Path(__file__).parent
src = here.parent / 'studium-upload'
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else here / 'site')
shutil.rmtree(out, ignore_errors=True)
for d in ('css', 'js', 'img', 'snd'):
    shutil.copytree(src / d, out / d)
shutil.copy(src / 'icon.svg', out)
for f in ('config.js', 'sync.js', 'teacher.js'):
    (out / 'js' / f).unlink()
for d in ('css', 'js', 'lib'):
    shutil.copytree(here / d, out / d, dirs_exist_ok=True)

def patch(name, *pairs):
    p = out / name
    s = p.read_text('utf-8')
    for a, b in pairs:
        assert a in s, f'{name}: nicht gefunden: {a[:70]}'
        s = s.replace(a, b)
    p.write_text(s, 'utf-8')

# Die Adresse darf nur #name enthalten
for f in ('app.js', 'course-page.js', 'views-courses.js'):
    s = (out / 'js' / f).read_text('utf-8')
    (out / 'js' / f).write_text(s.replace('#courses/', '#courses-'), 'utf-8')
app = (out / 'js/app.js').read_text('utf-8')
app = app[:app.rindex('\nrender();\nenter();')] + '\n'
a, b = app.index("${cloud.on() ? `<span"), app.index("Anmelden und abgleichen</button>'}") + len("Anmelden und abgleichen</button>'}")
app = app[:a] + '<span class="small muted">${esc(cloud.status)}</span>' + app[b:]
(out / 'js/app.js').write_text(app, 'utf-8')
patch('js/app.js', ("const [page, id] = location.hash.slice(1).split('/');", "const [page, ...rest] = location.hash.slice(1).split('-');\n  const id = rest.join('-');"),
      ('Sicherung enthält alles außer den abgelegten Dateien.', 'Die Sicherung enthält alles außer den Skripten und Bildern.'))
patch('js/covers.js', ("a.hash.split('/')[1]", "a.hash.slice(1).split('-').slice(1).join('-')"))
patch('js/store.js', ('files: [], sport: []', 'files: [], sport: [], chats: []'), ("'files', 'sport']", "'files', 'sport', 'chats']"))
s = (out / 'js/sprint.js').read_text('utf-8')
a = s.index('  if (!state.courses.length) return `')
s = s[:a] + '  if (!state.courses.length) return startPage(greet);' + s[s.index('\n', a):]
(out / 'js/sprint.js').write_text(s, 'utf-8')
patch('js/sprint.js', ("['Podcast-Folgen bereit'", "['Podcast-Prompts bereit'"))
patch('js/views-podcast.js', ('<button data-act="goto-course" data-id="${esc(next.course)}|audio">Audio hochladen</button>', ''))

html = (src / 'index.html').read_text('utf-8')
for a, b in (('<title>Studium</title>', '<title>Studium</title>\n  <meta name="claude:search" content="Lernplaner für die Uni mit Prüfungssprint, Kapitel-Checkliste, Lernkarten, Skript-Leser, KI-Lehrer, Podcast-Prompts, Sport, Essensideen, Rezeptbuch mit Mengenrechner und sortierter Einkaufsliste. Man hakt Kapitel ab, lernt Karten und fragt den Lehrer. Ruhige Tuschebilder, helle und dunkle Ansicht, für Handy, iPad und PC.">'),
             ('  <link rel="manifest" href="manifest.webmanifest">\n', ''),
             ('  <script src="js/config.js"></script>\n', ''),
             ('css/sprint.css">', 'css/sprint.css">\n  <link rel="stylesheet" href="css/artifact.css">'),
             ('<body>\n', '<body>\n  <p id="netz" role="status" hidden></p>\n'),
             ('js/sync.js"></script>', 'js/cloud.js"></script>\n  <script src="js/scripts.js"></script>'),
             ('  <script src="js/teacher.js"></script>\n', ''),
             ('  <script src="js/app.js"></script>', '  <script src="js/claude.js"></script>\n  <script src="js/teacher.js"></script>\n  <script src="js/app.js"></script>\n  <script src="js/start.js"></script>')):
    assert a in html, a
    html = html.replace(a, b)
(out / 'index.html').write_text(html, 'utf-8')
print(sum(1 for f in out.rglob('*') if f.is_file()), 'Dateien')
