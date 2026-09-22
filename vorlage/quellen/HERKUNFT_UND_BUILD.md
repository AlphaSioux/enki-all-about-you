# Herkunft, Lizenz und reproduzierbarer Build

Der neue eigene Python-Code wird unter AGPL-3.0-or-later bereitgestellt. Vollständiger Lizenztext: ../LICENSE.txt. Das Paket enthält den eigenen Quellcode; für Swiss Ephemeris und pyswisseph gelten die mitgelieferten ursprünglichen Lizenztexte. Keine Garantie, insbesondere keine Garantie für die Laufzeitumgebung eines anderen Kontos.

Unverändert aus Nutzer-Upload HD+Astro NEU-20260921T132640Z-1-001.zip:

- engine/seph/sepl_18.se1
- engine/seph/semo_18.se1
- engine/seph/seas_18.se1
- engine/seph/sefstars.txt
- engine/wheels/pyswisseph-2.10.3.2-cp311-cp311-manylinux_2_17_x86_64.manylinux2014_x86_64.whl

Die jeweiligen SHA256-Prüfsummen stehen in engine/dependencies.sha256.json.

Zusätzlich aus PyPI heruntergeladen: pyswisseph-2.10.3.2.tar.gz. Der vollständige unveränderte Quellcode ist hier beigefügt. Quelle: https://pypi.org/project/pyswisseph/2.10.3.2/

Zusätzlich gebaut: pyswisseph-2.10.3.2-cp312-cp312-linux_x86_64.whl.

Buildumgebung: CPython 3.12.14, Linux x86_64, glibc 2.39, GCC/G++, setuptools und wheel. Kein Source-Patch.

Reproduktionsbefehl in einer passenden Linux-Buildumgebung (nicht als Windows-Befehl gedacht):

```sh
CC=gcc CXX=g++ LDSHARED='gcc -shared' python3 -m pip wheel --no-deps --no-build-isolation --no-index --wheel-dir wheels pyswisseph-2.10.3.2.tar.gz
```

Compiler, Python-Header und Buildwerkzeuge müssen bereits vorhanden sein.

Nachträglich gebaut (21.09.2026, weil Code Interpreter inzwischen CPython 3.13.5 verwendet und PyPI für 2.10.3.2 nur Wheels bis cp311 anbietet):

- pyswisseph-2.10.3.2-cp313-cp313-manylinux2014_x86_64.manylinux_2_17_x86_64.whl
- pyswisseph-2.10.3.2-cp314-cp314-manylinux2014_x86_64.manylinux_2_17_x86_64.whl (Vorsorge für ein späteres Python-Update der Sandbox)

Buildumgebung: offizielles PyPA-Image quay.io/pypa/manylinux2014_x86_64 (CentOS 7, glibc 2.17, CPython 3.13.15 bzw. 3.14), anschließend `auditwheel repair --strip`. Quellarchiv unverändert, SHA256 vor dem Build mit PyPI abgeglichen (c54c305e…624d). Kein Source-Patch. Das mitgelieferte sqlite3 aus dem Quellarchiv wird einkompiliert, damit das Wheel keine externe sqlite-Bibliothek braucht. Laut auditwheel sind nur glibc-Symbole bis 2.14 nötig, daher laufen die Wheels auf jedem Linux x86_64 mit glibc ≥ 2.17.

Reproduktion: siehe build_manylinux_wheels.sh in diesem Ordner.

Die Zielnutzung in Code Interpreter installiert nur fertige Wheels, baut nichts und verwendet keine Netzwerkverbindung.

Das kompakte Laufzeit-ZIP ist für die eigene Chat-Sitzung gedacht. Bei Weitergabe das Gesamtpaket einschließlich Quellen und Lizenzen verwenden.
