#!/usr/bin/env python3
"""Génère les artefacts hors dépôt d'Opération Sillage.

Usage (organisateur uniquement) :
  python tools/build_sillage_artifacts.py --out /chemin/prive --seed "secret long"

Le répertoire produit contient les livrables joueurs dans ``files/`` et un
``organizer-manifest.json`` contenant les flags à injecter dans le portail.
Ne jamais versionner ni distribuer ce manifeste.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
import random
import shutil
import subprocess
import tempfile
import zlib
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from scapy.all import DNS, DNSQR, IP, UDP, wrpcap  # type: ignore[import-untyped]


def secret(seed: bytes, name: str, size: int = 16) -> bytes:
    return hmac.new(seed, name.encode(), hashlib.sha256).digest()[:size]


def token(seed: bytes, name: str) -> str:
    return base64.b32encode(secret(seed, name, 10)).decode().rstrip("=").lower()


def run(*args: str, cwd: Path | None = None) -> str:
    return subprocess.run(args, cwd=cwd, check=True, text=True, capture_output=True).stdout


def build_archive(seed: bytes, target: Path, flag: str) -> None:
    """Archive ZIP avec image ext4 et blob AES-GCM supprimé."""
    with tempfile.TemporaryDirectory(prefix="sillage-kora-") as temp:
        root = Path(temp)
        message_id = f"<kora.{token(seed, 'message-id')}@relay.pighack.local>"
        password = hashlib.sha256(message_id.encode()).hexdigest()[:16].encode()
        nonce = secret(seed, "kora-nonce", 12)
        plaintext = (
            "BORDEREAU 17 — RELAIS PIGHACK\n"
            "Preuve récupérée après évacuation de la baie Kora.\n"
            f"FLAG={flag}\nTOKEN={token(seed, 'token-a')}\n"
        ).encode()
        encrypted = b"SGCM1" + nonce + AESGCM(hashlib.sha256(password).digest()).encrypt(nonce, plaintext, b"kora-bordereau-v1")
        (root / "bordereau.bin").write_bytes(encrypted)
        (root / "notice.txt").write_text("Inventaire normalisé des sauvegardes. Rien à signaler.\n")
        image = root / "archives.img"
        with image.open("wb") as fp:
            fp.truncate(32 * 1024 * 1024)
        run("mkfs.ext4", "-q", "-F", str(image))
        # debugfs crée puis supprime le bordereau : sa récupération est la
        # première compétence recherchée, pas un grep du ZIP.
        run("debugfs", "-w", "-R", "mkdir /evidence", str(image))
        run("debugfs", "-w", "-R", f"write {root / 'notice.txt'} /evidence/inventory.txt", str(image))
        run("debugfs", "-w", "-R", f"write {root / 'bordereau.bin'} /evidence/bordereau-17.enc", str(image))
        run("debugfs", "-w", "-R", "rm /evidence/bordereau-17.enc", str(image))
        eml = (
            "From: Kora <kora@relay.pighack.local>\n"
            "To: archive@relay.pighack.local\n"
            f"Message-ID: {message_id}\n"
            "Subject: Bordereau d’évacuation\n\n"
            "Le bordereau suit la procédure de chiffrement du relais.\n"
        )
        (root / "briefing.eml").write_text(eml)
        readme = (
            "EXPORT KORA — chaîne de conservation\n\n"
            f"SHA256(archives.img) = {hashlib.sha256(image.read_bytes()).hexdigest()}\n"
            "L’image doit être analysée sans modification. Le bordereau évacué "
            "n’apparaît plus dans l’arborescence active.\n"
        )
        (root / "README.txt").write_text(readme)
        # Le ZIP joueur ne doit contenir ni le blob source ni les documents
        # temporaires utilisés pour construire l'image : seule la copie
        # supprimée dans l'ext4 est une piste recevable.
        delivery = root / "delivery"
        delivery.mkdir()
        for name in ("README.txt", "briefing.eml", "archives.img"):
            shutil.copy2(root / name, delivery / name)
        shutil.make_archive(str(target.with_suffix("")), "zip", delivery)


def build_dns(seed: bytes, target: Path, flag: str) -> None:
    """PCAP DNS avec fragments base32, contrôle d'intégrité et leurres."""
    payload = json.dumps({"operation": "sillage", "flag": flag, "token": token(seed, "token-d")}, separators=(",", ":")).encode()
    encoded = base64.b32encode(zlib.compress(payload)).decode().rstrip("=").lower()
    chunks = [encoded[pos:pos + 24] for pos in range(0, len(encoded), 24)]
    packets = []
    for index in range(22):
        name = f"www{index}.example{index % 4}.test."
        packets.append(IP(src="192.168.23.10", dst="192.168.23.1") / UDP(sport=42000 + index, dport=53) / DNS(rd=1, qd=DNSQR(qname=name)))
    for seq, fragment in enumerate(chunks, start=1):
        check = hashlib.sha256(f"{seq}|{fragment}".encode()).hexdigest()[:8]
        name = f"{seq:03d}.{check}.{fragment}.beacon.sillage.test."
        packets.append(IP(src="192.168.23.77", dst="192.168.23.1") / UDP(sport=50000 + seq, dport=53) / DNS(rd=1, qd=DNSQR(qname=name)))
        # Leurres plausibles, mais checksum invalide : l'ordre de capture seul
        # ne peut donc pas suffire.
        packets.append(IP(src="192.168.23.77", dst="192.168.23.1") / UDP(sport=51000 + seq, dport=53) / DNS(rd=1, qd=DNSQR(qname=f"{seq:03d}.deadbeef.{fragment}.beacon.sillage.test.")))
    random.Random(secret(seed, "pcap-order")).shuffle(packets)
    wrpcap(str(target), packets)


def build_final(seed: bytes, target: Path, flags: dict[str, str]) -> None:
    with tempfile.TemporaryDirectory(prefix="sillage-final-") as temp:
        root = Path(temp)
        tokens = {key: value.removeprefix("PGH{").removesuffix("}").rsplit("_", 1)[-1] for key, value in flags.items()}
        order = ["sillage-dns", "archives-kora", "portail-miroir", "otp-ombre"]
        material = "SILLAGE/v1|" + "|".join(tokens[key] for key in order)
        key = hashlib.sha256(material.encode()).digest()
        final_flag = flags["noeud-fantome"]
        nonce = secret(seed, "final-nonce", 12)
        vault = b"SGCM1" + nonce + AESGCM(key).encrypt(nonce, f"RELAIS SCELLÉ\nFLAG={final_flag}\n".encode(), b"sillage-final-v1")
        (root / "relay.vault").write_bytes(vault)
        (root / "timeline.ndjson").write_text("\n".join(json.dumps({"sequence": n + 1, "cell": key}) for n, key in enumerate(order)) + "\n")
        (root / "format.md").write_text("# Dérivation\n\n`SHA256(\"SILLAGE/v1|\" + token_1 + \"|\" + token_2 + \"|\" + token_3 + \"|\" + token_4)`\n\nL’ordre vient de `timeline.ndjson`. Le coffre est AES-GCM, AAD `sillage-final-v1`.\n")
        shutil.make_archive(str(target.with_suffix("")), "gztar", root)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--seed", required=True, help="secret organisateur, non versionné")
    args = parser.parse_args()
    out = args.out.resolve()
    files = out / "files"
    files.mkdir(parents=True, exist_ok=True)
    seed = args.seed.encode()
    flags = {key: f"PGH{{{key.replace('-', '_')}_{token(seed, key)}}}" for key in ("archives-kora", "portail-miroir", "otp-ombre", "sillage-dns", "noeud-fantome")}
    build_archive(seed, files / "kora_export.zip", flags["archives-kora"])
    build_dns(seed, files / "sillage-dns.pcapng", flags["sillage-dns"])
    build_final(seed, files / "noeud-fantome", flags)
    (out / "organizer-manifest.json").write_text(json.dumps({"flags": flags}, indent=2) + "\n")
    print(f"Artefacts créés dans {out}; manifeste organisateur hors diffusion.")


if __name__ == "__main__":
    main()
