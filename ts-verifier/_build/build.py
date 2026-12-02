#!/usr/bin/env python3
"""TS 결격사유 검증 데스크 — pc.html / mobile.html / index.html 빌드.

엔진(engine.js)과 사유 파서(parser.js)는 기존 index.html(커밋 8f3e1ef)에서
그대로 떼어낸 파일입니다. 판정 로직은 절대 수정하지 않습니다.

실행: python3 ts-verifier/_build/build.py
"""
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent          # ts-verifier/


def rd(name: str) -> str:
    return (HERE / name).read_text(encoding="utf-8")


def build(tpl: str, css: str, layout: str, out: str) -> None:
    html = rd(tpl)
    for token, value in (
        ("{{CSS}}", css),
        ("{{ENGINE}}", rd("engine.js")),
        ("{{PARSER}}", rd("parser.js")),
        ("{{UICORE}}", rd("ui-core.js")),
        ("{{LAYOUT}}", rd(layout)),
    ):
        html = html.replace(token, value)
    (OUT / out).write_text(html, encoding="utf-8")
    print(f"{out}: {len(html):,} bytes")


def main() -> None:
    base = rd("css/base.css")
    build("pc.html.tpl", base + "\n" + rd("css/pc.css"), "pc.js", "pc.html")
    build("mobile.html.tpl", base + "\n" + rd("css/mobile.css"), "mobile.js", "mobile.html")
    (OUT / "index.html").write_text(rd("index.tpl"), encoding="utf-8")
    print("index.html written")


if __name__ == "__main__":
    main()
