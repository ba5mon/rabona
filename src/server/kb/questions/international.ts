import "server-only";
import { q } from "../types";

export const international = [
  q("in-wc-winners", "international", 1, "Name a country that won the men's World Cup (1930–2022).", [
    "Brazil", "Germany", "Argentina", "France", "Italy", "Spain", "England", "Uruguay",
  ]),
  q("in-wc-hosts", "international", 1, "Name a country that has hosted (or co-hosted) the men's World Cup (1930–2026).", [
    "Brazil", "Qatar", "Germany", "Russia", "South Africa", "France", "United States", "Mexico", "England",
    "Italy", "Spain", "Japan", "South Korea", "Argentina", "Uruguay", "Canada", "Sweden", "Switzerland", "Chile",
  ]),
  q("in-euro-winners", "international", 1, "Name a country that has won the men's European Championship (1960–2024).", [
    "Spain", "Germany", "France", "Italy", "Portugal", "Netherlands", "Greece", "Denmark", "Soviet Union", "Czechoslovakia",
  ]),
  q("in-copa-winners", "international", 2, "Name a country that has won the Copa América.", [
    "Argentina", "Brazil", "Uruguay", "Chile", "Colombia", "Paraguay", "Peru", "Bolivia",
  ]),
  q("in-afcon-winners", "international", 2, "Name a country that has won the Africa Cup of Nations.", [
    "Egypt", "Cameroon", "Senegal", "Nigeria", "Ghana", "Ivory Coast", "Algeria", "Morocco", "Tunisia",
    "South Africa", "Zambia", "DR Congo", "Ethiopia", "Sudan", "Congo",
  ]),
  q("in-asian-cup-winners", "international", 2, "Name a country that has won the AFC Asian Cup.", [
    "Japan", "Qatar", "Saudi Arabia", "Iran", "South Korea", "Australia", "Iraq", "Kuwait", "Israel",
  ]),
  q("in-wc-top-three", "international", 3, "Name a country that has finished in the top three at a men's World Cup (1930–2022).", [
    "Brazil", "Germany", "Argentina", "France", "Italy", "Croatia", "Netherlands", "Spain", "England", "Uruguay",
    "Belgium", "Sweden", "Portugal", "Turkey", "Poland", "Hungary", "Czechoslovakia", "Chile", "Austria", "United States",
  ]),
  q("in-wc-2022-teams", "international", 1, "Name a country that played at the 2022 World Cup in Qatar.", [
    "Argentina", "France", "Brazil", "England", "Morocco", "Portugal", "Spain", "Germany", "Croatia", "Qatar",
    "Netherlands", "Belgium", "Saudi Arabia", "Japan", "United States", "Mexico", "Senegal", "Uruguay",
    "South Korea", "Cameroon", "Ghana", "Switzerland", "Poland", "Denmark", "Australia", "Tunisia", "Serbia",
    "Ecuador", "Iran", "Canada", "Wales", "Costa Rica",
  ]),
  q("in-african-wc", "international", 2, "Name an African nation that played at a men's World Cup (1930–2022).", [
    "Egypt", "Nigeria", "Cameroon", "Morocco", "Senegal", "Ghana", "Ivory Coast", "Algeria", "Tunisia",
    "South Africa", "DR Congo", "Togo", "Angola",
  ]),
  q("in-afc-wc", "international", 3, "Name a nation that played at a men's World Cup as an Asian (AFC) representative (1930–2022).", [
    "Japan", "South Korea", "Saudi Arabia", "Iran", "Australia", "Qatar", "North Korea", "China|China PR",
    "Iraq", "Kuwait", "United Arab Emirates", "Israel", "Dutch East Indies",
  ]),
  q("in-concacaf-wc", "international", 3, "Name a CONCACAF nation that played at a men's World Cup (1930–2022).", [
    "Mexico", "United States", "Costa Rica", "Canada", "Honduras", "Panama", "Jamaica", "Trinidad and Tobago",
    "El Salvador", "Haiti", "Cuba",
  ]),
  q("in-conmebol", "international", 1, "Name one of the ten CONMEBOL (South American) national teams.", [
    "Brazil", "Argentina", "Uruguay", "Colombia", "Chile", "Ecuador", "Peru", "Paraguay", "Venezuela", "Bolivia",
  ]),
  q("in-euro-hosts", "international", 2, "Name a country that hosted matches at a men's European Championship (1960–2024).", [
    "Germany", "France", "England", "Portugal", "Italy", "Spain", "Netherlands", "Belgium", "Austria",
    "Switzerland", "Poland", "Ukraine", "Sweden", "Scotland", "Denmark", "Hungary", "Russia", "Romania",
    "Azerbaijan", "Yugoslavia", "West Germany",
  ]),
  q("in-olympic-gold", "international", 3, "Name a country that has won men's Olympic football gold.", [
    "Brazil", "Argentina", "Spain", "Hungary", "Mexico", "Cameroon", "Nigeria", "Great Britain", "Uruguay",
    "France", "Italy", "Soviet Union", "Yugoslavia", "Poland", "East Germany", "Czechoslovakia", "Sweden",
    "Belgium", "Canada",
  ]),
  q("in-womens-wc", "international", 2, "Name a country that has won the FIFA Women's World Cup.", [
    "United States", "Germany", "Spain", "Japan", "Norway",
  ]),
  q("in-nicknames", "international", 2, "Give the nickname of any men's national team (e.g. La Roja).", [
    "Three Lions", "Seleção|Selecao|A Seleção|Canarinho|Canarinha", "La Albiceleste|Albiceleste",
    "Les Bleus", "Azzurri|Gli Azzurri", "Die Mannschaft|DFB-Elf", "Oranje|Clockwork Orange", "La Roja",
    "Atlas Lions|Lions of the Atlas", "Super Eagles", "Black Stars", "Indomitable Lions", "Socceroos",
    "Samurai Blue", "La Celeste|Celeste", "Red Devils|Les Diables Rouges", "Vatreni|Kockasti",
    "The Elephants|Les Éléphants|Les Elephants|Elephants", "Bafana Bafana", "The Pharaohs|Pharaohs",
    "Lions of Teranga|Teranga Lions", "Al Annabi|The Maroons|Al-Annabi", "Taegeuk Warriors",
    "Team Melli", "El Tri", "The Dragons|Dragons", "Boys in Green", "Green Falcons",
    "Les Fennecs|Desert Foxes|Fennecs", "Carthage Eagles|Eagles of Carthage", "Lions of Mesopotamia", "Los Cafeteros|Cafeteros",
    "La Tricolor", "La Vinotinto|Vinotinto", "Los Ticos|Ticos", "Reggae Boyz", "Canucks", "USMNT|Stars and Stripes|The Yanks",
    "Seleção das Quinas|Selecao das Quinas|A Selecção", "Danish Dynamite", "Blågult|Blagult", "Nati|Rossocrociati",
    "Ay-Yıldızlılar|Crescent-Stars|Ay Yildizlilar", "Orły|White Eagles|Biało-Czerwoni",
  ]),
  q("in-wc-final-reds", "international", 3, "Name a player sent off in a men's World Cup final.", [
    "Zinedine Zidane", "John Heitinga|Heitinga", "Marcel Desailly|Desailly", "Pedro Monzón|Monzon|Pedro Monzon",
    "Gustavo Dezotti|Dezotti",
  ]),
  q("in-euro24-qf", "international", 2, "Name a country that reached the quarter-finals of Euro 2024.", [
    "Spain", "England", "Germany", "France", "Portugal", "Netherlands", "Turkey", "Switzerland",
  ]),
];
