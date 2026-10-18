#!/usr/bin/env python3
"""Outil d'encodage/décodage fourni pour l'exercice.

Usage :
  python3 ende.py -d password.txt flag.txt.en   # déchiffrer
  python3 ende.py -e password.txt monclair.txt  # chiffrer
"""
import base64
import sys


def transform(data, key):
    return bytes(b ^ key[i % len(key)] for i, b in enumerate(data))


def main():
    if len(sys.argv) != 4 or sys.argv[1] not in ("-d", "-e"):
        print(__doc__)
        return
    mode, pwfile, infile = sys.argv[1], sys.argv[2], sys.argv[3]
    key = open(pwfile, "rb").read().strip()
    raw = open(infile, "rb").read()
    if mode == "-d":
        raw = base64.b64decode(raw)
    out = transform(raw, key)
    if mode == "-e":
        out = base64.b64encode(out)
    sys.stdout.buffer.write(out + b"\n")


if __name__ == "__main__":
    main()
