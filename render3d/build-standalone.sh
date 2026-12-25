#!/bin/bash
set -e
out=/workspace/the-watch/standalone/the-watch.html
mkdir -p "$(dirname "$out")"
{
  sed 's|<link rel="stylesheet" href="css/style.css">|<style>|' index.html | sed '/<style>/r css/style.css' > /tmp/s1.html
  python3 - <<'PY'
import re
html = open('/tmp/s1.html').read()
css = open('/workspace/the-watch/css/style.css').read()
html = html.replace('<style>', '<style>\n' + css + '\n</style>', 1)
scripts = []
for m in re.finditer(r'<script src="(js/[^"]+)"></script>', html):
    scripts.append(m.group(1))
html = re.sub(r'<script src="js/[^"]+"></script>\n?', '', html)
inline = '\n'.join('<script>\n' + open('/workspace/the-watch/' + s).read() + '\n</script>' for s in scripts)
html = html.replace('</body>', inline + '\n</body>')
open('/workspace/the-watch/standalone/the-watch.html', 'w').write(html)
print('standalone bytes', len(html))
PY
} 
