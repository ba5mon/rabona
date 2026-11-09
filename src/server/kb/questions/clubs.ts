import "server-only";
import { q } from "../types";

export const clubs = [
  q("cl-ucl-winners", "clubs", 1, "Name a club that has won the European Cup / Champions League (up to 2025).", [
    "Real Madrid", "Barcelona", "Liverpool", "Bayern Munich", "AC Milan", "Manchester United", "Chelsea",
    "Inter", "Manchester City", "Juventus", "Ajax", "Paris Saint-Germain", "Porto", "Borussia Dortmund",
    "Benfica", "Nottingham Forest", "Celtic", "Aston Villa", "Olympique de Marseille", "Hamburger SV",
    "PSV Eindhoven", "Feyenoord", "Steaua Bucharest", "Red Star Belgrade",
  ]),
  q("cl-english-champions", "clubs", 2, "Name a club that has been champion of England's top flight.", [
    "Manchester United", "Liverpool", "Arsenal", "Chelsea", "Manchester City", "Leicester City", "Everton",
    "Blackburn Rovers", "Aston Villa", "Tottenham Hotspur", "Leeds United", "Nottingham Forest", "Newcastle United",
    "Derby County", "Sunderland", "Wolverhampton Wanderers", "Sheffield Wednesday", "Huddersfield Town",
    "Ipswich Town", "Burnley", "Preston North End", "Portsmouth|Pompey", "West Bromwich Albion", "Sheffield United",
  ]),
  q("cl-italian-champions", "clubs", 2, "Name a club that has been champion of Italy.", [
    "Juventus", "AC Milan", "Inter", "Napoli", "AS Roma", "Lazio", "Fiorentina", "Torino", "Genoa", "Bologna",
    "Sampdoria", "Cagliari", "Hellas Verona", "Pro Vercelli", "Casale", "Novese",
  ]),
  q("cl-laliga-champions", "clubs", 1, "Name a club that has won La Liga.", [
    "Real Madrid", "Barcelona", "Atlético Madrid", "Valencia", "Athletic Bilbao", "Real Sociedad",
    "Deportivo La Coruña", "Sevilla", "Real Betis",
  ]),
  q("cl-bundesliga-champions", "clubs", 2, "Name a club that has won the Bundesliga (since 1963).", [
    "Bayern Munich", "Borussia Dortmund", "Bayer Leverkusen", "Borussia Mönchengladbach", "Werder Bremen",
    "VfB Stuttgart", "Hamburger SV", "VfL Wolfsburg", "1. FC Kaiserslautern", "1. FC Köln", "1860 Munich",
    "1. FC Nürnberg", "Eintracht Braunschweig",
  ]),
  q("cl-france-champions", "clubs", 2, "Name a club that has been champion of France (Ligue 1 / Division 1).", [
    "Paris Saint-Germain", "Olympique de Marseille", "Olympique Lyonnais", "AS Saint-Étienne", "AS Monaco",
    "Lille OSC|Olympique Lillois", "FC Nantes", "Girondins de Bordeaux", "Stade de Reims", "OGC Nice", "Montpellier HSC", "RC Lens",
    "AJ Auxerre", "RC Strasbourg", "FC Sochaux", "FC Sète|Sete|FC Sete", "Roubaix-Tourcoing|Roubaix Tourcoing|CO Roubaix-Tourcoing",
    "Racing Club de Paris|Racing Paris|RC Paris|Racing Club Paris", // champions 1935–36
  ]),
  q("cl-uefa-cup-winners", "clubs", 2, "Name a club that has won the UEFA Cup / Europa League (1972–2025).", [
    "Sevilla", "Liverpool", "Manchester United", "Chelsea", "Atlético Madrid", "Inter", "Juventus",
    "Tottenham Hotspur", "Porto", "Villarreal", "Eintracht Frankfurt", "Atalanta", "Bayern Munich", "Real Madrid",
    "Valencia", "Ajax", "Feyenoord", "PSV Eindhoven", "Borussia Mönchengladbach", "Napoli", "Parma", "Galatasaray",
    "Schalke 04", "Bayer Leverkusen", "Zenit Saint Petersburg", "Shakhtar Donetsk", "CSKA Moscow", "IFK Göteborg",
    "Anderlecht", "Ipswich Town",
  ]),
  q("cl-fa-cup-winners", "clubs", 1, "Name a club that has won the FA Cup.", [
    "Arsenal", "Manchester United", "Chelsea", "Liverpool", "Tottenham Hotspur", "Manchester City", "Aston Villa",
    "Newcastle United", "Everton", "Blackburn Rovers", "West Ham United", "Leicester City", "Crystal Palace",
    "Wigan Athletic", "Portsmouth|Pompey", "Wolverhampton Wanderers", "West Bromwich Albion", "Bolton Wanderers",
    "Sheffield United", "Sheffield Wednesday", "Leeds United", "Sunderland", "Nottingham Forest", "Southampton|Saints",
    "Ipswich Town", "Coventry City", "Wimbledon|Wimbledon FC|Crazy Gang", "Derby County", "Charlton Athletic",
    "Blackpool", "Cardiff City", "Huddersfield Town", "Burnley", "Barnsley", "Preston North End", "Bury",
    "Notts County", "Bradford City", "Wanderers|The Wanderers", "Old Etonians", "Old Carthusians",
    "Royal Engineers", "Oxford University", "Clapham Rovers", "Blackburn Olympic",
  ]),
  q("cl-libertadores", "clubs", 2, "Name a club that has won the Copa Libertadores (up to 2025).", [
    "Boca Juniors", "River Plate", "Flamengo", "Palmeiras", "Independiente|Independiente de Avellaneda", "Peñarol|Penarol",
    "Santos", "São Paulo", "Grêmio|Gremio", "Estudiantes|Estudiantes de La Plata", "Nacional|Club Nacional|Nacional Montevideo",
    "Corinthians", "Fluminense", "Botafogo", "Internacional|Inter de Porto Alegre|SC Internacional", "Cruzeiro",
    "Olimpia|Club Olimpia", "Atlético Mineiro|Atletico Mineiro|Galo", "Racing Club|Racing", "Vélez Sarsfield|Velez Sarsfield|Velez",
    "Colo-Colo|Colo Colo", "Atlético Nacional|Atletico Nacional", "Vasco da Gama|Vasco", "San Lorenzo",
    "Argentinos Juniors", "Once Caldas", "LDU Quito|Liga de Quito|LDU",
  ]),
  q("cl-scottish-champions", "clubs", 2, "Name a club that has been champion of Scotland.", [
    "Celtic", "Rangers", "Aberdeen|Dons", "Heart of Midlothian|Hearts", "Hibernian|Hibs", "Dundee United",
    "Dundee", "Kilmarnock", "Motherwell", "Third Lanark", "Dumbarton",
  ]),
  q("cl-eredivisie", "clubs", 3, "Name a club that has won the Eredivisie (1956–2025).", [
    "Ajax", "PSV Eindhoven", "Feyenoord", "AZ Alkmaar", "FC Twente", "Sparta Rotterdam|Sparta",
    "DWS|DWS Amsterdam", "DOS|DOS Utrecht", "Rapid JC|Rapid JC Heerlen",
  ]),
  q("cl-portugal", "clubs", 2, "Name a club that has been champion of Portugal.", [
    "Benfica", "Porto", "Sporting CP", "Boavista", "Belenenses|Os Belenenses|CF Os Belenenses",
  ]),
  q("cl-club-world-cup", "clubs", 2, "Name a club that has won the FIFA Club World Cup (2000–2025).", [
    "Real Madrid", "Barcelona", "Chelsea", "Manchester City", "Bayern Munich", "Liverpool", "Manchester United",
    "AC Milan", "Inter", "Corinthians", "São Paulo", "Internacional|Inter de Porto Alegre|SC Internacional",
  ]),
  q("cl-ever-present", "clubs", 2, "Name a club that has played in every Premier League season (1992–93 to 2025–26).", [
    "Arsenal", "Manchester United", "Liverpool", "Chelsea", "Everton|Toffees", "Tottenham Hotspur",
  ]),
  q("cl-treble", "clubs", 2, "Name a club that won a continental treble of league, domestic cup and European Cup / Champions League.", [
    "Manchester United", "Barcelona", "Bayern Munich", "Manchester City", "Inter", "Paris Saint-Germain",
    "Celtic", "Ajax", "PSV Eindhoven",
  ]),
  q("cl-ucl-final-never-won", "clubs", 3, "Name a club that reached a European Cup / Champions League final but has never won one (as of 2025).", [
    "Atlético Madrid", "Arsenal", "Tottenham Hotspur", "Valencia", "Bayer Leverkusen", "AS Monaco", "AS Roma",
    "Sampdoria", "Leeds United", "Stade de Reims", "Fiorentina", "Eintracht Frankfurt", "Partizan|Partizan Belgrade",
    "Panathinaikos", "AS Saint-Étienne", "Borussia Mönchengladbach", "Club Brugge", "Malmö FF|Malmo|Malmö|Malmo FF",
  ]),
  q("cl-cwc-winners", "clubs", 3, "Name a club that won the European Cup Winners' Cup (1961–1999).", [
    "Barcelona", "Chelsea", "AC Milan", "Manchester United", "Arsenal", "Tottenham Hotspur", "Juventus",
    "Bayern Munich", "Everton", "Ajax", "Lazio", "Atlético Madrid", "Paris Saint-Germain", "Valencia",
    "West Ham United", "Manchester City", "Borussia Dortmund", "Dynamo Kyiv", "Anderlecht", "Hamburger SV",
    "Rangers", "Aberdeen|Dons", "Sampdoria", "Parma", "Fiorentina", "Werder Bremen", "Sporting CP", "Real Zaragoza",
    "KV Mechelen|Mechelen", "Slovan Bratislava|Slovan", "1. FC Magdeburg|Magdeburg", "Dinamo Tbilisi|Dynamo Tbilisi",
  ]),
  q("cl-english-euro", "clubs", 2, "Name an English club that has won a major UEFA trophy or the Inter-Cities Fairs Cup.", [
    "Liverpool", "Manchester United", "Chelsea", "Tottenham Hotspur", "Arsenal", "Manchester City",
    "Nottingham Forest", "Aston Villa", "West Ham United", "Everton", "Ipswich Town", "Leeds United", "Newcastle United",
    "Crystal Palace|Palace", // Conference League 2026
  ]),
];
