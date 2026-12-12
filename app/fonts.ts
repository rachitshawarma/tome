import {
  IM_Fell_English,
  EB_Garamond,
  Cormorant_Garamond,
  Playfair_Display,
  Libre_Caslon_Text,
  Old_Standard_TT,
  Cinzel,
  UnifrakturMaguntia,
  Abril_Fatface,
  Oswald,
  Bebas_Neue,
  Josefin_Sans,
  Montserrat,
  Special_Elite,
  Caveat,
} from "next/font/google";

// Self-hosted by Next at build time: no runtime calls to Google.
// Only the two interface fonts are preloaded; spine fonts load when first used.
const imFell = IM_Fell_English({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-im-fell", display: "swap" });
const ebGaramond = EB_Garamond({ weight: ["400", "500", "600", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-eb-garamond", display: "swap" });

const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "700"], variable: "--font-cormorant" });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-playfair" });
const caslon = Libre_Caslon_Text({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-caslon" });
const oldStandard = Old_Standard_TT({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-old-standard" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-cinzel" });
const fraktur = UnifrakturMaguntia({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-fraktur" });
const abril = Abril_Fatface({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-abril" });
const oswald = Oswald({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-oswald" });
const bebas = Bebas_Neue({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-bebas" });
const josefin = Josefin_Sans({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-josefin" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-montserrat" });
const specialElite = Special_Elite({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-special-elite" });
const caveat = Caveat({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-caveat" });

export const fontVariables = [
  imFell, ebGaramond, cormorant, playfair, caslon, oldStandard, cinzel, fraktur,
  abril, oswald, bebas, josefin, montserrat, specialElite, caveat,
]
  .map((f) => f.variable)
  .join(" ");
