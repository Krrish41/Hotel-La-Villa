"""Fetches furniture and textures from Poly Haven (polyhaven.com, all CC0) into a folder that is not in the repo."""
import hashlib
import json
import pathlib
import urllib.request

CACHE = pathlib.Path(__file__).parent / "assets"
API = "https://api.polyhaven.com/files/"


def read(url):
    request = urllib.request.Request(url, headers={"User-Agent": "room-renderer"})
    with urllib.request.urlopen(request, timeout=60) as answer:
        return answer.read()


def save(entry, place):
    if place.exists():
        return place
    data = read(entry["url"])
    if hashlib.md5(data).hexdigest() != entry["md5"]:
        raise RuntimeError(f"{entry['url']} arrived damaged")
    place.parent.mkdir(parents=True, exist_ok=True)
    place.write_bytes(data)
    return place


def files(name):
    listing = CACHE / "listings" / f"{name}.json"
    if not listing.exists():
        listing.parent.mkdir(parents=True, exist_ok=True)
        listing.write_bytes(read(API + name))
    return json.loads(listing.read_text())


def model(name, size="2k"):
    """Path of the glTF file of a model."""
    entry = files(name)["gltf"][size]["gltf"]
    folder = CACHE / "models" / name
    for path, part in entry["include"].items():
        save(part, folder / path)
    return save(entry, folder / f"{name}.gltf")


def texture(name, kind, size="2k"):
    """Path of one picture of a texture: Diffuse, Rough or Displacement."""
    return save(files(name)[kind][size]["jpg"], CACHE / "textures" / f"{name}-{kind.lower()}.jpg")
