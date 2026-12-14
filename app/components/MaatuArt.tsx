// Original Maatu stickers. The three rising dots echo the speech mark.
// All paths use the same 48-unit canvas and render without an emoji font.
const ink = "#242038",
  milk = "#fff6de",
  gold = "#ffbb54",
  coral = "#fa7968",
  mint = "#75dec6",
  blue = "#8fcaff",
  lilac = "#c9acff";
const palette = [mint, gold, coral, blue, lilac];
function face(color: string, mood: string) {
  return (
    <g>
      <path fill={color} d="M6 18Q6 6 20 6h9q13 0 13 13v7q0 12-14 12h-9l-9 6 1-9Q6 32 6 25Z" />
      <path d="M15 19v3m16-3v3M19 27q5 5 10-1" strokeWidth="3" />
      <path stroke={milk} d="M13 25h2m17 0h2" />
      {mood === "you" && <path fill={milk} d="M29 7q6-8 10-1 7-2 5 5l-9 5Z" />}
      {mood === "youp" && <path fill={coral} d="m19 35 5 3 6-3v8l-6-3-5 3Z" />}
      {mood === "she" && <path fill={coral} d="M23 9Q18 0 13 6 6 5 9 13l7-1 5 4Z" />}
      {mood === "he" && <path fill={blue} d="M9 12Q13 0 28 5l8 7Z" />}
      {mood === "i" && <path d="M34 9l2-6m3 9 6-3" stroke={gold} strokeWidth="3" />}
    </g>
  );
}

export function MaatuArt({ id, size = 40, family = "" }: { id: string; size?: number; family?: string }) {
  const seed = Array.from(id).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 0);
  const a = palette[seed % 5],
    b = palette[(seed + 2) % 5];
  const icon = () => {
    switch (id) {
      case "i":
      case "you":
      case "youp":
      case "he":
      case "she":
        return face(a, id);
      case "we":
      case "they":
        return (
          <>
            <g transform="translate(0 2) scale(.72)">{face(a, "")}</g>
            <g transform="translate(14 13) scale(.7)">{face(b, "")}</g>
          </>
        );
      case "hero":
        return (
          <>
            {face(gold, "")}
            <path d="M4 22C4-4 44-6 44 22" strokeWidth="3" />
            <path fill={lilac} d="M8 17q-8 0-6 13l7 1Zm32 0q8 0 6 13l-7 1Z" />
          </>
        );
      case "harmonium":
        return (
          <>
            <rect x="3" y="8" width="42" height="34" rx="4" fill={coral} />
            <path d="M5 13h38v12H5z" fill={milk} />
            <path d="M12 13v7m6-7v7m11-7v7m7-7v7" strokeWidth="4" />
            <path d="M6 31h36M6 36h36" stroke={gold} strokeWidth="3" />
            <path d="M18 30h12v7H18z" fill={ink} />
          </>
        );
      case "keyboard":
        return (
          <g transform="rotate(8 24 24)">
            <rect x="2" y="10" width="44" height="26" rx="5" fill={lilac} />
            <path d="M5 21h38v12H5z" fill={milk} />
            <path d="M12 21v6m6-6v6m11-6v6m7-6v6" strokeWidth="4" />
            <path d="M7 15h6m22 0h6" />
            <rect x="19" y="13" width="10" height="5" fill={mint} />
          </g>
        );
      case "piano":
      case "play":
        return (
          <g transform="rotate(-8 24 24)">
            <rect x="3" y="9" width="42" height="31" rx="5" fill={a} />
            <path fill={milk} d="M6 17h36v19H6Z" />
            <path d="M13 18v17m7-17v17m8-17v17m7-17v17" />
            <path strokeWidth="4" d="M13 17v9m7-9v9m15-9v9" />
            <path stroke={ink} d="M9 13h5m22 0h3" />
          </g>
        );
      case "violin":
        return (
          <g transform="rotate(20 24 24)">
            <path fill={gold} d="M20 16c-7-4-11 1-8 6q6 4-1 8c-9 15 25 17 18 0q-7-4-1-8c3-5-1-10-8-6Z" />
            <path d="M20 6v24m-4 1h8m-7-20h6" strokeWidth="3" />
            <circle cx="20" cy="6" r="3" fill={coral} />
            <path d="M37 3v35" stroke={milk} strokeWidth="3" />
            <path d="M34 2q-5 10 0 36" stroke={coral} />
          </g>
        );
      case "veena":
        return (
          <g transform="rotate(-31 24 24)">
            <circle cx="11" cy="26" r="11" fill={coral} />
            <circle cx="36" cy="30" r="6" fill={gold} />
            <path d="M11 22h31v6H11Z" fill={gold} />
            <path d="M23 23v4m5-4v4m5-4v4" />
            <path d="M40 28q9-6 1-10l-3 3" strokeWidth="3" stroke={milk} />
          </g>
        );
      case "guitar":
        return (
          <>
            <path fill={a} d="M27 14q-9-4-11 5C3 19-1 34 11 41s17-4 17-10q9-3 5-12Z" />
            <path fill={gold} d="m20 24 17-18-1-2 6-2 4 5-3 6-2-2-17 17Z" />
            <circle cx="20" cy="27" r="5" fill={ink} />
            <path d="m11 32 5 5" />
          </>
        );
      case "tabla":
        return (
          <>
            {[0, 1].map((i) => (
              <g key={i} transform={i ? "translate(25 4) scale(.88 1)" : "translate(1 11)"}>
                <path d="M2 9h21l-3 19q-8 4-15 0Z" fill={i ? gold : blue} />
                <path d="M7 14l3 14 3-13 3 13 3-14" />
                <ellipse cx="12" cy="9" rx="11" ry="6" fill={milk} />
                <ellipse cx="12" cy="9" rx="4" ry="2" fill={ink} />
              </g>
            ))}
          </>
        );
      case "drums":
      case "taala":
      case "clap":
        return (
          <>
            <path fill={a} d="M6 19h36l-3 18q-16 10-30 0Z" />
            <path d="m10 24 7 13 6-11 8 11 7-14" />
            <ellipse cx="24" cy="19" rx="18" ry="7" fill={milk} />
            <ellipse cx="24" cy="19" rx="6" ry="3" fill={ink} />
            <path stroke={gold} strokeWidth="4" d="m6 4 12 12M42 4 30 15" />
          </>
        );
      case "count":
        return (
          <>
            <path fill={mint} d="M4 7h40v34H4Z" />
            <path d="M6 18h36M6 30h36" />
            {[12, 20, 35].map((x) => (
              <circle key={x} cx={x} cy="18" r="4" fill={milk} />
            ))}
            <circle cx="29" cy="30" r="5" fill={coral} />
          </>
        );
      case "ask":
      case "answer":
      case "speak":
        return (
          <>
            {face(a, "")}
            <circle cx="37" cy="12" r="10" fill={milk} />
            <text x="37" y="17" textAnchor="middle" stroke="none" fill={ink} fontSize="15" fontWeight="bold">
              {id === "ask" ? "?" : id === "answer" ? "!" : "…"}
            </text>
          </>
        );
      case "flute":
        return (
          <g transform="rotate(50 24 24)">
            <rect x="19" y="1" width="10" height="46" rx="2" fill={gold} />
            <path d="M19 6h10m-10 35h10" stroke={coral} strokeWidth="3" />
            <path d="M24 11v1m0 8v1m0 4v1m0 4v1m0 4v1" strokeWidth="3" />
          </g>
        );
      case "write":
      case "name":
      case "check":
        return (
          <g transform="rotate(38 24 24)">
            <path fill={gold} d="M18 2h12v35l-6 9-6-9Z" />
            <path d="M18 9h12m-12 27h12M24 14v1m0 5v1m0 5v1" strokeWidth="3" />
          </g>
        );
      case "sing":
      case "record":
      case "mic":
        return (
          <g transform="rotate(22 24 24)">
            <rect x="15" y="3" width="18" height="28" rx="9" fill={a} />
            <path d="M10 18q0 18 14 18t14-18M24 37v6m-8 0h16M16 12h6m-6 6h6" stroke={milk} strokeWidth="3" />
          </g>
        );
      case "listen":
      case "earphones":
        return (
          <>
            <path stroke={milk} strokeWidth="5" d="M6 30Q6 6 24 6t18 24" />
            <rect x="3" y="21" width="13" height="20" rx="5" fill={coral} />
            <rect x="32" y="21" width="13" height="20" rx="5" fill={coral} />
          </>
        );
      case "practise":
      case "repeat":
      case "present":
      case "review":
        return (
          <>
            <path stroke={a} strokeWidth="5" d="M7 22A17 17 0 0 1 39 15M41 26A17 17 0 0 1 9 33" />
            <path fill={a} d="m28 19 14-15v17ZM20 29 6 44V27Z" />
            <circle cx="24" cy="24" r="4" fill={milk} />
          </>
        );
      case "past":
      case "future":
      case "cont":
      case "time":
        return (
          <>
            <circle cx="24" cy="25" r="19" fill={a} />
            <path d="M24 11v14l10 6M18 3h12" strokeWidth="4" />
            <circle cx="24" cy="25" r="3" fill={milk} />
          </>
        );
      case "read":
      case "learn":
      case "book":
      case "decks":
      case "rules":
      case "study":
        return (
          <>
            <path fill={a} d="M3 9q12-4 21 4 9-8 21-4v29q-10-3-21 4-9-7-21-4Z" />
            <path d="M24 13v28M9 16l9 2m-9 5 9 2m12-7 9-2m-9 9 9-2" />
          </>
        );
      case "teach":
      case "explain":
      case "frames":
        return (
          <>
            <path fill={mint} d="M5 6h38v29H5Z" />
            <path d="M17 35l-5 9m19-9 5 9" stroke={gold} strokeWidth="4" />
            <path d="m11 24 9-8 6 6 10-9m-6 0h6v6" />
          </>
        );
      case "drink":
      case "tea":
      case "coffee":
      case "milk":
      case "juice":
        return (
          <>
            <path d="M31 19q20-5 11 11l-9 1" stroke={milk} strokeWidth="4" />
            <path fill={a} d="M5 16h31q2 26-15 26T5 16Z" />
            <path stroke={milk} d="M14 12q-5-4 0-9m10 9q-5-4 0-9" />
            <path d="M14 26q5 6 11 0" />
          </>
        );
      case "eat":
      case "food":
      case "rice":
      case "cook":
        return (
          <>
            <path fill={milk} d="M6 25Q7 14 14 14q4-8 12-3 11-2 16 14Z" />
            <path fill={coral} d="M3 24h42q-5 18-21 18T3 24Z" />
            <path stroke={gold} strokeWidth="3" d="M29 20 39 3m-6 17L46 7" />
          </>
        );
      case "go":
      case "come":
      case "auto":
      case "travel":
      case "drive":
      case "transport":
        return (
          <>
            <path fill={gold} d="M4 36V15q0-7 7-7h21l11 17v11Z" />
            <path fill={blue} d="M9 13h12v12H9Zm18 0h4l7 12H27Z" />
            <circle cx="12" cy="36" r="6" fill={milk} />
            <circle cx="36" cy="36" r="6" fill={milk} />
          </>
        );
      case "buy":
      case "sell":
      case "shopping":
      case "pay":
      case "money":
        return (
          <>
            <path fill={a} d="M7 15h34l3 28H4Z" />
            <path d="M16 19V9a8 7 0 0 1 16 0v10" stroke={milk} strokeWidth="3" />
            <path d="m18 30 5 5 9-10" strokeWidth="3" />
          </>
        );
      case "tune":
      case "tech":
      case "shapes":
        return (
          <>
            <rect x="4" y="5" width="40" height="38" rx="7" fill={a} />
            {[14, 24, 34].map((x, i) => (
              <g key={x}>
                <path d={`M${x} 12v24`} />
                <circle cx={x} cy={[19, 30, 15][i]} r="4" fill={milk} />
              </g>
            ))}
          </>
        );
      case "home":
      case "place":
        return (
          <>
            <path fill={a} d="M8 20v22h32V20L24 6Z" />
            <path fill={milk} d="M18 42V26h12v16Z" />
            <path d="M3 23 24 4l21 19" stroke={gold} strokeWidth="4" />
          </>
        );
      case "water":
      case "hotwater":
        return (
          <>
            <path fill={blue} d="M24 2Q7 23 9 31a15 14 0 0 0 30 0Q41 23 24 2Z" />
            <path d="M16 30q0 7 7 8" stroke={milk} strokeWidth="4" />
          </>
        );
      case "music":
      case "dance":
      case "song":
      case "concert":
        return (
          <>
            <path stroke={a} strokeWidth="5" d="M15 36V12l24-7v25M16 18l22-6" />
            <ellipse cx="10" cy="36" rx="8" ry="6" fill={a} />
            <ellipse cx="34" cy="30" rx="8" ry="6" fill={a} />
          </>
        );
      case "none":
        return (
          <>
            <circle cx="24" cy="24" r="16" stroke={milk} />
            <path d="m13 35 22-22" stroke={milk} />
          </>
        );
      default:
        if (family && ["food", "place", "drink", "music", "money", "study", "home", "tech", "transport"].includes(family))
          return <MaatuArt id={family} size={48} />;
        if (family === "people" || id === "scenes") return face(a, "");
        return (
          <g transform={`rotate(${(seed % 19) - 9} 24 24)`}>
            <path fill={a} d="M5 15Q5 6 15 6h19q10 0 10 11v11q0 9-10 9H21l-11 8 1-9q-6-2-6-10Z" />
            <text
              x="24"
              y="30"
              textAnchor="middle"
              fill={ink}
              stroke="none"
              fontFamily="var(--font-newsreader),serif"
              fontWeight="700"
              fontSize="22"
            >
              {id.slice(0, 2)}
            </text>
            <circle cx="39" cy="9" r="5" fill={b} />
          </g>
        );
    }
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      stroke={ink}
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icon()}
    </svg>
  );
}
