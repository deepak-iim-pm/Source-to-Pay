from pathlib import Path
import argparse
p=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description="Build the self-contained SpendFlow prototype")
parser.add_argument("--out",type=Path,default=p/"SpendFlow_S2P_Enterprise_Prototype.html")
args=parser.parse_args()
html=(p/"shell.html").read_text(encoding="utf-8")
for marker,name in [("/* CSS */","style.css"),("/* MODEL */","model.js"),("/* UI */","ui.js")]:
    value=(p/name).read_text(encoding="utf-8")
    assert marker in html, marker
    assert "</script" not in value.lower() if name.endswith(".js") else "</style" not in value.lower()
    html=html.replace(marker,value)
args.out.parent.mkdir(parents=True,exist_ok=True)
args.out.write_text(html,encoding="utf-8")
print("Built",args.out,args.out.stat().st_size,"bytes")
