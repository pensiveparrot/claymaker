"""Keep the documents true.

    python tests/docs.py            every link, picture and anchor resolves,
                                    and every request in the tool documents is valid
    python tests/docs.py --write    rewrite docs/corpus.md from the recorded run

docs/corpus.md lists every model that another program wrote and ClayMaker
opened. It is made from tests/models-results.txt, never typed by hand, and
the check fails when the two differ.
"""
from collections import Counter, defaultdict
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PAGES = ['README.md', 'guide.html', 'index.html', 'SPEC.md', 'tools/README.md', 'tools/playbook.md', 'plugins/README.md', 'docs/*.md']
FORMATS = {'stl': 'STL', 'obj': 'OBJ', 'ply': 'PLY', 'glb': 'GLB', 'off': 'OFF', 'fbx': 'FBX'}


# ---- Links ----
def anchors(path):
    """Every place inside a file that a link may point at."""
    text = path.read_text(encoding='utf8')
    found = set(re.findall(r'\bid="([^"]+)"', text))
    if path.suffix == '.md':
        seen = Counter()
        for title in re.findall(r'^#{1,6} +(.+?)\s*$', re.sub(r'```.*?```', '', text, flags=re.S), re.M):
            title = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', title)
            # The rule GitHub uses: keep letters, digits, hyphens and spaces.
            slug = re.sub(r'[^\w\- ]', '', title.lower().replace('`', '')).replace(' ', '-')
            found.add(slug + (f'-{seen[slug]}' if seen[slug] else ''))
            seen[slug] += 1
    return found


def links(path):
    text = path.read_text(encoding='utf8')
    if path.suffix == '.md':
        text = re.sub(r'```.*?```', '', text, flags=re.S)
        yield from re.findall(r'\]\(<?([^)\s>]+)>?(?: "[^"]*")?\)', text)
    yield from re.findall(r'\b(?:href|src)="([^"]+)"', text)


def check_links():
    problems, known, count = [], {}, 0
    for pattern in PAGES:
        for page in sorted(ROOT.glob(pattern)):
            for link in links(page):
                if re.match(r'[a-z][a-z0-9+.-]*:', link) or link.startswith('//'):
                    continue
                count += 1
                target, _, anchor = link.partition('#')
                target, _, query = target.partition('?')
                file = (page.parent / target).resolve() if target else page
                where = f'{page.relative_to(ROOT).as_posix()}: {link}'
                if not file.exists():
                    problems.append(where + ' (no such file)')
                elif anchor and not query and file.suffix in ('.md', '.html'):
                    if file not in known:
                        known[file] = anchors(file)
                    if anchor not in known[file]:
                        problems.append(where + ' (no such heading)')
    return count, problems


# ---- Requests ----
def check_requests():
    """Every request and recipe written in the tool documents is one today's tools accept."""
    import json
    sys.path.insert(0, str(ROOT/'tools'))
    from clay_tools import TOOLS, check
    asks = ('source', 'demo', 'primitives', 'recipe', 'pixels', 'formats')
    count, problems = 0, []
    for name in ('tools/README.md', 'docs/workshops.md'):
        text = (ROOT/name).read_text(encoding='utf8')
        blocks = [(text[:m.start()].count('\n') + 2, m[1]) for m in re.finditer(r'```json\n(.*?)```', text, re.S)]
        blocks += [(n, line) for n, line in enumerate(text.splitlines(), 1) if line.startswith('{') and line.endswith('}')]
        for line, block in blocks:
            try:
                request = json.loads(block)
            except ValueError:
                continue  # A shortened answer, shown with an ellipsis.
            if not isinstance(request, dict):
                continue
            if request.get('claymaker') == 'recipe':
                request = dict(recipe=request)
            if not any(key in request for key in asks):
                continue
            count += 1
            reasons = []
            for tool in TOOLS:
                try:
                    check(tool, json.loads(json.dumps(request)))
                    break
                except Exception as error:
                    reasons.append(str(error))
            else:
                problems.append(f'{name} line {line}: no tool accepts this request. {min(reasons, key=len)[:160]}')
    return count, problems


# ---- The list of downloaded models ----
def sources():
    """What was downloaded. The first 12 letters of a SHA-256 lead to repository, commit and path."""
    found = {}
    for name in ('models.txt', 'fbx-models.txt'):
        for line in (ROOT/'tests'/name).read_text(encoding='utf8').splitlines():
            fields = line.split()
            if len(fields) >= 2:
                owner, repo, commit, *path = fields[1].split('/')
                found[fields[0][:12]] = (f'{owner}/{repo}', commit, '/'.join(path))
    return found


def number(text):
    return float(text.replace('−', '-'))


def corpus():
    lines = (ROOT/'tests'/'models-results.txt').read_text(encoding='utf8').splitlines()
    where, files, refused, notes = sources(), [], [], []
    named = {line.split('/')[0] for line in lines}
    for line in lines:
        key, _, rest = line.partition(': ')
        # A refused file has no number: it is the one of that name without a line of its own.
        mark = key.split('/')[0] if '/' in key else next((k for k, v in where.items() if v[2].endswith('/' + key) and k not in named), None)
        if mark not in where or not rest:
            continue
        repo, commit, path = where[mark]
        kind = FORMATS[path.rsplit('.', 1)[-1].lower()]
        link = f'[{path.rsplit("/", 1)[-1].replace("%20", " ")}](https://github.com/{repo}/blob/{commit}/{path})'
        size = re.search(r'(\d+) bytes; (\d+) (?:vertices|points); (\d+) triangles', rest)
        if 'expected rejection' in rest:
            refused.append(f'- {link} from `{repo}`: {rest.split("expected rejection: ")[1]}')
        elif not size:
            notes.append(f'- {link}: {rest}')
        elif kind == 'FBX':
            how = 'the OBJ its own program saved' if 'own program' in rest else 'Three.js'
            extras = [word for word in ('paint', 'pictures', 'Z up') if word in rest]
            worst = number(re.search(r'largest difference (\S+) of the size', rest)[1])
            files.append((kind, repo, commit, link, int(size[1]), int(size[3]), worst, f'matches {how}' + (', ' + ', '.join(extras) if extras else '')))
        else:
            worst = max(number(value) for value in rest.split('OFF: ')[1].split(' / '))
            files.append((kind, repo, commit, link, int(size[1]), int(size[3]), worst, 'project, GLB, PLY, STL and OFF return'))
    programs = next(line for line in lines if line.startswith('Programs that signed their files: ')).split(': ', 1)[1]
    signed, unsigned = programs.rsplit('; ', 1)
    verdict = lines[-1]
    plain = [f for f in files if f[0] != 'FBX']
    fbx = [f for f in files if f[0] == 'FBX']
    repos = defaultdict(list)
    for f in files:
        repos[f[1], f[2]].append(f)
    count = lambda n: f'{n:,}'
    out = ['# Models from other programs', '',
           '<!-- Made by `python tests/docs.py --write` from tests/models-results.txt. Do not edit by hand. -->', '',
           f'**{len(files) + len(refused)} files that other programs wrote, from {len({r for r, _ in repos})} public repositories. '
           f'{len(files)} open and return exact. {len(refused)} are refused, each with its reason.**', '',
           f'The last recorded run ends with: `{verdict}`', '',
           '## How a file passes', '',
           '1. The file is downloaded from a pinned commit and must match its recorded SHA-256, so it cannot change unnoticed.',
           '2. ClayMaker opens it. Every corner of every triangle is compared with what an independent reader (Three.js, or Assimp for OFF) gets from the same bytes.',
           '3. ClayMaker saves it as a project, GLB, PLY, STL and OFF. Each of the five must return every corner in place: 5 comparisons per model.',
           '4. A joint is added and keyed, the result is exported as animated GLB, and Three.js must pose every point where ClayMaker does.',
           '5. An FBX file is compared with the OBJ that its own program saved beside it (every corner within 0.11% of the size, the surface area within 0.2%), '
           'or with the Three.js FBX reader where there is none.', '',
           f'Largest difference in the five-way return: **{max(f[6] for f in plain):.2g}** in the file’s own units, which is the rounding of 32-bit numbers. '
           f'Largest difference for FBX: **{max(f[6] for f in fbx):.2g}** of the model’s size, on skinned samples whose reference was saved in a pose. '
           f'Half of the FBX files differ by less than {sorted(f[6] for f in fbx)[len(fbx) // 2]:.1g}.', '',
           '## Who wrote them', '',
           'A program is counted only when its name is inside the file: a glTF generator, an STL header, an FBX creator or a comment.', '',
           '| Program | Files |', '|---|---:|']
    out += [f'| {name} | {n} |' for name, n in (entry.rsplit(' ', 1) for entry in signed.split(', '))]
    out += [f'| No name in the file | {unsigned.split()[0]} |', '', '## By format', '', '| Format | Files | Triangles | Largest file |', '|---|---:|---:|---:|']
    for kind in FORMATS.values():
        mine = [f for f in files if f[0] == kind]
        if mine:
            out.append(f'| {kind} | {len(mine)} | {count(sum(f[5] for f in mine))} | {count(max(f[4] for f in mine))} bytes |')
    out += [f'| **All** | **{len(files)}** | **{count(sum(f[5] for f in files))}** | |', '', '## Where they come from', '',
            '| Repository, at a pinned commit | Files | Formats | Triangles |', '|---|---:|---|---:|']
    for (repo, commit), mine in sorted(repos.items(), key=lambda entry: (-len(entry[1]), entry[0])):
        kinds = ', '.join(sorted({f[0] for f in mine}))
        out.append(f'| [{repo}](https://github.com/{repo}/tree/{commit}) | {len(mine)} | {kinds} | {count(sum(f[5] for f in mine))} |')
    out += ['', '## Refused, with the reason', '', 'A file that cannot be opened correctly is refused in plain words. It is never half opened.', ''] + refused
    out += ['', '## Notes from the run', '', 'Triangles with a repeated corner cover no surface. ClayMaker drops them and says how many.', ''] + notes
    out += ['', '## Every file', '']
    for kind in FORMATS.values():
        mine = sorted((f for f in files if f[0] == kind), key=lambda f: -f[5])
        if not mine:
            continue
        unit = 'share of size' if kind == 'FBX' else 'file units'
        out += [f'<details><summary>{kind}: {len(mine)} files, {count(sum(f[5] for f in mine))} triangles</summary>', '',
                f'| File | From | Bytes | Triangles | Largest difference ({unit}) | Check |', '|---|---|---:|---:|---:|---|']
        out += [f'| {link} | {repo} | {count(size)} | {count(triangles)} | {worst:.2g} | {how} |' for _, repo, _, link, size, triangles, worst, how in mine]
        out += ['', '</details>', '']
    return '\n'.join(out) + '\n'


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    page = ROOT/'docs'/'corpus.md'
    wanted = corpus()
    if '--write' in sys.argv:
        page.parent.mkdir(exist_ok=True)
        page.write_text(wanted, encoding='utf8', newline='\n')
    count, problems = check_links()
    asked, refused = check_requests()
    problems += refused
    if not page.exists() or page.read_text(encoding='utf8') != wanted:
        problems.append('docs/corpus.md is older than tests/models-results.txt. Run: python tests/docs.py --write')
    print('\n'.join(problems + [f'{count} links, {asked} requests, {len(problems)} problems. ' + ('FAIL' if problems else 'PASS')]))
    sys.exit(bool(problems))
