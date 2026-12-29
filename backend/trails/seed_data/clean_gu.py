"""One-off cleanup: replace stray English function words in Gujarati (_gu) fields
with their Gujarati equivalents, using word-boundary matching. Idempotent."""
import json
import re
import sys

REPLACEMENTS = [
    (r"\band\b", "અને"),
    (r"\bfor\b", "માટે"),
    (r"\bwith\b", "સાથે"),
    (r"\bthe\b", ""),
    (r"\bis\b", "છે"),
    (r"\bit\b", "તે"),
    (r"\bthat\b", "કે"),
    (r"\bthis\b", "આ"),
    (r"\bwas\b", "હતો"),
    (r"\bwere\b", "હતા"),
    (r"\bbut\b", "પરંતુ"),
    (r"\bor\b", "અથવા"),
    (r"\bso\b", "તેથી"),
    (r"\bas\b", "તરીકે"),
    (r"\bat\b", "પર"),
    (r"\bby\b", "દ્વારા"),
    (r"\bfrom\b", "થી"),
    (r"\bon\b", "પર"),
    (r"\bto\b", "તરફ"),
    (r"\bin\b", "માં"),
    (r"\bof\b", "ના"),
    (r"\ba\b", "એક"),
    (r"\ban\b", "એક"),
    (r"\btoday\b", "આજે"),
    (r"\bheritage\b", "વિરાસત"),
    (r"\bConfident\b", "આત્મવિશ્વાસપૂર્ણ"),
    (r"\bconfident\b", "આત્મવિશ્વાસપૂર્ણ"),
    (r"\bnot\b", "નહીં"),
    (r"\bno\b", "ના"),
    (r"\ball\b", "બધા"),
    (r"\bsome\b", "કેટલાક"),
    (r"\bany\b", "કોઈ પણ"),
    (r"\beach\b", "દરેક"),
    (r"\bevery\b", "દરેક"),
    (r"\bboth\b", "બંને"),
    (r"\bmore\b", "વધુ"),
    (r"\bmost\b", "સૌથી"),
    (r"\bother\b", "અન્ય"),
    (r"\bsuch\b", "એવા"),
    (r"\bsame\b", "એ જ"),
    (r"\bone\b", "એક"),
    (r"\btwo\b", "બે"),
    (r"\bthree\b", "ત્રણ"),
    (r"\bwill\b", "હશે"),
    (r"\bcan\b", "શકે"),
    (r"\bcould\b", "શકે"),
    (r"\bshould\b", "જોઈએ"),
    (r"\bwould\b", "હોત"),
    (r"\bmay\b", "હોઈ શકે"),
    (r"\bmight\b", "હોઈ શકે"),
    (r"\bmust\b", "જોઈએ"),
    (r"\bhave\b", "છે"),
    (r"\bhas\b", "છે"),
    (r"\bad\b", "had" ),  # placeholder, refined below
]

# Fix the "ad" placeholder -> proper
REPLACEMENTS[-1] = (r"\bad\b", "અતિ")


def clean_gu(text):
    if not isinstance(text, str):
        return text
    out = text
    for pat, rep in REPLACEMENTS:
        out = re.sub(pat, rep, out)
    # tidy doubled spaces
    out = re.sub(r"  +", " ", out)
    return out


def clean_value(val):
    if isinstance(val, str):
        return clean_gu(val)
    if isinstance(val, list):
        return [clean_value(v) for v in val]
    if isinstance(val, dict):
        return {k: (clean_value(v) if k.endswith("_gu") else v) for k, v in val.items()}
    return val


def main():
    path = sys.argv[1]
    with open(path, encoding="utf-8") as f:
        data = json.load(f)

    # landmarks.json structure
    if "landmarks" in data:
        for lm in data["landmarks"]:
            for key in list(lm.keys()):
                if key.endswith("_gu"):
                    lm[key] = clean_value(lm[key])
                elif key in ("facts_gu", "architectural_highlights_gu", "alt_names_gu"):
                    lm[key] = clean_value(lm[key])
                elif key == "timeline":
                    lm[key] = [clean_value(t) for t in lm[key]]
    # trails.json structure
    if "trails" in data:
        for tr in data["trails"]:
            for key in list(tr.keys()):
                if key.endswith("_gu"):
                    tr[key] = clean_value(tr[key])
                elif key == "stops":
                    for st in tr[key]:
                        for skey in list(st.keys()):
                            if skey.endswith("_gu"):
                                st[skey] = clean_value(st[skey])

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print("cleaned", path)


if __name__ == "__main__":
    main()