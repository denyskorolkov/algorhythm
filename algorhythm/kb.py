"""The knowledge base: TOML files in kb/, loaded once."""
import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KB = ROOT / "kb"


def _toml(name):
    return tomllib.loads((KB / f"{name}.toml").read_text(encoding="utf-8"))


def _json(name):
    path = KB / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def markers():
    return _toml("markers")


def patterns():
    return _toml("patterns")


def antimarkers():
    return _toml("antimarkers")["anti"]


def problems():
    return _toml("problems")["problem"]


def pairs():
    return _toml("problems")["pairs"]


def families():
    return _toml("families")


def votes():
    return _json("votes")


def compiled(table):
    return {key: re.compile(m["re"], re.I | re.A) for key, m in table.items()}
