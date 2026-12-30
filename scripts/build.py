from pathlib import Path
import json,base64,shutil
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
if dist.exists(): shutil.rmtree(dist)
(dist/'server').mkdir(parents=True)
(dist/'.openai').mkdir()
assets={'/'+p.relative_to(root/'web').as_posix():base64.b64encode(p.read_bytes()).decode() for p in (root/'web').rglob('*.webp')}
pages={'/'+p.relative_to(root/'web').as_posix().removesuffix('index.html'):p.read_text() for p in (root/'web/gallery').rglob('index.html')}
source='const HOME_HTML='+json.dumps((root/'web/index.html').read_text(),ensure_ascii=False)+';\nconst GALLERY_PAGES='+json.dumps(pages,ensure_ascii=False)+';\nconst ASSETS='+json.dumps(assets)+';\n'+(root/'worker/main.mjs').read_text()
(dist/'server/index.js').write_text(source)
shutil.copyfile(root/'.openai/hosting.json',dist/'.openai/hosting.json')
