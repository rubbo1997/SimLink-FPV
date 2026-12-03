"""DJI Goggles 3 path: runs the bundled Shramko Goggles Link tool as a subprocess.

Goggles 3 has no DJI Virtual Flight mode, so the normal bridge engine cannot drive it. This edition
bundles the open-source Shramko Goggles Link (github.com/AndriiShramko/shramko-goggles-link, AGPL-3.0),
which puts the PC screen into Goggles 3 through a temporary root/service mode. That path enables root
on the goggles and has not been tested by this edition on real Goggles 3 hardware, so it is marked
EXPERIMENTAL and the user must accept the risk before anything runs.

This module only launches that tool and reports its console output; all the goggles work lives in the
bundled tool, whose full source ships in source.zip (AGPL compliance).
"""
import os
from pathlib import Path
import subprocess
import sys
import threading

WINDOWS = sys.platform == 'win32'
NO_WINDOW = 0x08000000 if WINDOWS else 0  # CREATE_NO_WINDOW
EXE_NAME = 'ShramkoGogglesLink.exe' if WINDOWS else 'ShramkoGogglesLink'
MAX_LINES = 300


def exe_path():
    """The bundled Goggles 3 tool: in the frozen app it sits in goggles3/ next to the executable."""
    override = os.environ.get('SIMLINK_GOGGLES3_EXE')
    if override:
        return Path(override)
    if getattr(sys, 'frozen', False):
        return Path(sys.executable).parent/'goggles3'/EXE_NAME
    # dev tree: the onefile build produced by the Shramko build script
    return Path(r'C:\simlink-fpv\goggles3-src\installer-out\onefile-dist\ShramkoGogglesLink-Setup-1.3.2.exe')


def available():
    return exe_path().is_file()


def _classify(line):
    """Map a console line from the tool to a coarse phase, or None to leave the phase unchanged."""
    low = line.lower()
    if 'waiting for the goggles' in low:
        return 'waiting'
    if 'your monitor is in the goggles' in low or 'streaming' in low or ' fps' in low or 'ready' in low:
        return 'streaming'
    if 'service mode' in low or 'installing' in low or 'receiver' in low or 'connecting' in low:
        return 'working'
    if 'error' in low or 'failed' in low or 'not found' in low or 'refused' in low:
        return 'error'
    return None


class Launcher:
    """Runs the bundled Goggles 3 tool and collects its output for the window."""

    def __init__(self):
        self._proc = None
        self._lock = threading.Lock()
        self._log = []
        self._phase = 'idle'

    def running(self):
        return self._proc is not None and self._proc.poll() is None

    def start(self):
        with self._lock:
            if self.running():
                return dict(ok=True)
            exe = exe_path()
            if not exe.is_file():
                return dict(error='O componente para Goggles 3 não foi encontrado nesta instalação.')
            self._log = []
            self._phase = 'starting'
            try:
                self._proc = subprocess.Popen(
                    [str(exe), '--no-update-check'], cwd=str(exe.parent),
                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                    stdin=subprocess.DEVNULL, text=True, encoding='utf-8', errors='replace',
                    bufsize=1, creationflags=NO_WINDOW)
            except Exception as exc:  # noqa: BLE001
                self._phase = 'error'
                self._append(f'Não foi possível iniciar: {exc}')
                return dict(error=str(exc))
            threading.Thread(target=self._read, daemon=True).start()
            return dict(ok=True)

    def _read(self):
        for line in self._proc.stdout:
            line = line.rstrip('\n')
            if not line:
                continue
            self._append(line)
            phase = _classify(line)
            if phase:
                with self._lock:
                    self._phase = phase
        code = self._proc.wait()
        with self._lock:
            if self._phase not in ('error',):
                self._phase = 'stopped'
            self._append(f'— A transmissão para o Goggles 3 terminou (código {code}).')

    def _append(self, text):
        with self._lock:
            self._log.append(text)
            if len(self._log) > MAX_LINES:
                self._log = self._log[-MAX_LINES:]

    def stop(self):
        with self._lock:
            proc = self._proc
        if proc and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=8)
            except Exception:  # noqa: BLE001
                try:
                    proc.kill()
                except Exception:  # noqa: BLE001
                    pass
        with self._lock:
            if self._phase != 'error':
                self._phase = 'stopped'
        return dict(ok=True)

    def snapshot(self):
        with self._lock:
            return dict(running=self.running(), phase=self._phase, log=list(self._log[-40:]))
