"""Build the Windows app folder in dist/ and, when Inno Setup is installed, the installer.

Needs the packages in requirements-app.txt plus PyInstaller. Run from any folder.
"""
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from goggles_bridge import __version__
from goggles_bridge.app.backend import APP_NAME
from goggles_bridge.app import branding

# the build the bridge is tested with; its gfxcapture repeats frames on a still screen, release 9.0 does not
FFMPEG = 'ffmpeg-2026-11-05-git-0893feba65-essentials_build'
FFMPEG_URL = f'https://github.com/GyanD/codexffmpeg/releases/download/2026-11-05-git-0893feba65/{FFMPEG}.zip'
FFMPEG_SHA256 = '763ca14d6896b4d8aabde8ff90be4f1428f8a21bd43e438a371be6d7ebf891a6'
# the bundled DJI Goggles 3 tool (Shramko Goggles Link, AGPL-3.0); its source ships in goggles3/source
GOGGLES3_EXE = ROOT/'goggles3-src'/'installer-out'/'onefile-dist'/'ShramkoGogglesLink-Setup-1.3.2.exe'
NOTICES = f'''{APP_NAME} é licenciado sob a GNU Affero General Public License v3.0 (AGPL-3.0-or-later). Veja LICENSE.txt.
{APP_NAME} is licensed under the GNU Affero General Public License v3.0 or later. See LICENSE.txt.

{APP_NAME} é derivado do Goggles Bridge, de Ammaar Alam e colaboradores: {branding.UPSTREAM_URL}
O código-fonte completo desta versão está em source.zip, nesta mesma pasta.
The complete source code of this version is in source.zip, in this folder.

This app includes:
- FFmpeg ({FFMPEG}), built by Gyan Doshi and licensed under the GPL v3.
  See ffmpeg/LICENSE.txt. Source: https://github.com/FFmpeg/FFmpeg/commit/0893feba65
- PyUSB, pywebview, pythonnet, and Python, under their own licenses.

Suporte experimental ao DJI Goggles 3 / Experimental DJI Goggles 3 support:
- Shramko Goggles Link, de Andrii Shramko e colaboradores, licenciado sob a AGPL-3.0-or-later.
  https://github.com/AndriiShramko/shramko-goggles-link
  O código-fonte acompanha esta versão em goggles3/source (e em source.zip).
  The source is included in goggles3/source (and in source.zip).
'''


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest()


def main():
    dist, cache = ROOT/'dist', ROOT/'packaging'/'cache'
    app = dist/APP_NAME
    archive = cache/f'{FFMPEG}.zip'
    if not archive.is_file():
        cache.mkdir(parents=True, exist_ok=True)
        print(f'Downloading {FFMPEG_URL}', flush=True)
        urllib.request.urlretrieve(FFMPEG_URL, archive)
    if sha256(archive) != FFMPEG_SHA256:
        raise SystemExit(f'{archive} does not match the pinned FFmpeg checksum. Delete it and build again')
    subprocess.run([sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', '--windowed', '--name', APP_NAME,
                    '--icon', str(ROOT/'packaging'/'simlink.ico'),
                    '--add-data', f"{ROOT/'goggles_bridge'/'app'/'ui'};goggles_bridge/app/ui",
                    # PyUSB loads its backends by name at run time
                    '--hidden-import', 'usb.backend.libusb0', '--hidden-import', 'usb.backend.libusb1',
                    '--distpath', str(dist), '--workpath', str(ROOT/'build'), '--specpath', str(ROOT/'build'),
                    str(ROOT/'scripts'/'goggles_bridge_app.py')], check=True, cwd=ROOT)
    (app/'ffmpeg').mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as bundle:
        for member, target in ((f'{FFMPEG}/bin/ffmpeg.exe', 'ffmpeg.exe'), (f'{FFMPEG}/LICENSE', 'LICENSE.txt')):
            (app/'ffmpeg'/target).write_bytes(bundle.read(member))
    # DJI Goggles 3 (experimental): the bundled Shramko tool, under goggles3/ next to the app
    if not GOGGLES3_EXE.is_file():
        raise SystemExit(f'{GOGGLES3_EXE} not found. Build it first with the Shramko build script')
    (app/'goggles3').mkdir(exist_ok=True)
    shutil.copyfile(GOGGLES3_EXE, app/'goggles3'/'ShramkoGogglesLink.exe')
    # AGPL corresponding source for the bundled Goggles 3 tool, minus build outputs
    g3src = ROOT/'goggles3-src'
    shutil.rmtree(app/'goggles3'/'source', ignore_errors=True)
    shutil.copytree(g3src, app/'goggles3'/'source',
                    ignore=shutil.ignore_patterns('installer-out', '_upstream', '__pycache__', '.git', '*.pyc'))
    if (g3src/'LICENSE').is_file():
        shutil.copyfile(g3src/'LICENSE', app/'LICENSE-goggles3-AGPL.txt')
    shutil.copyfile(ROOT/'LICENSE', app/'LICENSE.txt')
    # GPL-3.0 section 6(d): the corresponding source ships next to the program
    subprocess.run(['git', 'archive', '--format=zip', f'--prefix={APP_NAME.replace(" ", "")}-source/',
                    '-o', str(app/'source.zip'), 'HEAD'], check=True, cwd=ROOT)
    (app/'NOTICES.txt').write_text(NOTICES, encoding='utf-8')
    compiler = shutil.which('iscc') or next(
        (str(c) for c in (Path(r'C:\Program Files (x86)\Inno Setup 6\ISCC.exe'),
                          Path.home()/'AppData'/'Local'/'Programs'/'Inno Setup 6'/'ISCC.exe') if c.is_file()), '')
    if not compiler or not Path(compiler).is_file():
        print(f'Built {app}. Install Inno Setup 6 to build the installer')
        return
    subprocess.run([compiler, f'/DVersion={__version__}', f'/DName={APP_NAME}', f'/DPublisher={branding.PUBLISHER}',
                    str(ROOT/'packaging'/'installer.iss')], check=True)
    installer = dist/f'{APP_NAME.replace(" ", "")}-{__version__}-Setup.exe'
    print(f'Built {installer}\nSHA-256: {sha256(installer)}')


if __name__ == '__main__':
    main()
