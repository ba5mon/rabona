import "server-only";
import { q } from "../types";

export const stadiums = [
  q("st-wc-final-venues", "stadiums", 2, "Name a stadium that has hosted a men's World Cup final (1930–2026).", [
    "Maracanã|Maracana|Estadio do Maracana|Estádio Jornalista Mário Filho", "Wembley|Wembley Stadium|Old Wembley",
    "Lusail Stadium|Lusail|Lusail Iconic Stadium", "Estadio Azteca|Azteca|Estadio Banorte|Aztec Stadium",
    "Stade de France|Saint-Denis", "Olympiastadion Berlin|Berlin Olympic Stadium",
    "Luzhniki Stadium|Luzhniki", "Soccer City|FNB Stadium|Soccer City Stadium",
    "Rose Bowl|Pasadena", "International Stadium Yokohama|Yokohama|Nissan Stadium|Yokohama International Stadium",
    "Santiago Bernabéu|Bernabeu|Santiago Bernabeu|Estadio Santiago Bernabeu", "Stadio Olimpico|Olimpico|Olympic Stadium Rome",
    "Estadio Monumental|Monumental|El Monumental|Mas Monumental", "Olympiastadion Munich|Munich Olympic Stadium|Olympiastadion München",
    "MetLife Stadium|MetLife|New York New Jersey Stadium", "Estadio Centenario|Centenario",
    "Wankdorf Stadium|Wankdorf|Wankdorfstadion", "Råsunda Stadium|Rasunda|Rasunda Stadium|Råsunda",
    "Estadio Nacional|Estadio Nacional de Chile|Estadio Nacional Julio Martínez Prádanos",
    "Stade Olympique de Colombes|Colombes|Stade Yves-du-Manoir|Yves du Manoir", "Stadio Nazionale PNF|Stadio Nazionale|Stadio del Partito Nazionale Fascista|Stadio Flaminio",
  ]),
  q("st-ucl-final-venues", "stadiums", 3, "Name a stadium that hosted a Champions League final (1993–2025).", [
    "Wembley|Wembley Stadium", "Stade de France", "Stadio Olimpico|Olimpico", "Santiago Bernabéu|Bernabeu|Santiago Bernabeu",
    "San Siro|Giuseppe Meazza|Stadio Giuseppe Meazza", "Old Trafford", "Camp Nou|Nou Camp|Spotify Camp Nou",
    "Allianz Arena|Fussball Arena Munchen|Football Arena Munich", "Atatürk Olympic Stadium|Ataturk|Ataturk Olympic Stadium|Atatürk",
    "Estádio da Luz|Estadio da Luz|Da Luz|Stadium of Light Lisbon", "Olympiastadion Berlin|Berlin Olympic Stadium",
    "Olympiastadion Munich|Munich Olympic Stadium", "Luzhniki Stadium|Luzhniki", "Millennium Stadium|Principality Stadium|Cardiff",
    "Metropolitano|Wanda Metropolitano|Civitas Metropolitano|Riyadh Air Metropolitano", "Estádio do Dragão|Estadio do Dragao|Dragao",
    "Olympic Stadium Athens|OAKA|Spyros Louis|Athens Olympic Stadium", "Johan Cruyff Arena|Amsterdam Arena|Amsterdam ArenA",
    "Hampden Park|Hampden", "Arena AufSchalke|Veltins-Arena|Veltins Arena|AufSchalke", "Ernst Happel Stadium|Ernst-Happel-Stadion|Praterstadion|Prater",
    "NSC Olimpiyskiy|Olimpiyskiy|Olympic Stadium Kyiv|Olimpiyskiy Stadium|Olimpiyskyi|Olimpiysky|Olimpyk|Kyiv Olympic Stadium",
  ]),
  q("st-euro-final-venues", "stadiums", 3, "Name a stadium that hosted a men's European Championship final (1960–2024).", [
    "Wembley|Wembley Stadium", "Stade de France", "Olympiastadion Berlin|Berlin Olympic Stadium", "Estádio da Luz|Estadio da Luz|Da Luz",
    "Santiago Bernabéu|Bernabeu|Santiago Bernabeu", "Parc des Princes", "Stadio Olimpico|Olimpico", "Ernst Happel Stadium|Ernst-Happel-Stadion|Praterstadion|Prater",
    "NSC Olimpiyskiy|Olimpiyskiy|Olympic Stadium Kyiv|Olimpiyskyi|Olimpiysky|Olimpyk|Kyiv Olympic Stadium", "De Kuip|Feijenoord Stadion|Stadion Feijenoord", "Olympiastadion Munich|Munich Olympic Stadium",
    "Ullevi|Nya Ullevi", "Heysel Stadium|Heysel|King Baudouin Stadium", "Red Star Stadium|Rajko Mitić Stadium|Marakana|Stadion Crvena Zvezda",
  ]),
  q("st-qatar-2022", "stadiums", 2, "Name a stadium that hosted matches at the 2022 World Cup.", [
    "Lusail Stadium|Lusail|Lusail Iconic Stadium", "Al Bayt Stadium|Al Bayt", "Khalifa International Stadium|Khalifa International|Khalifa Stadium|Khalifa",
    "Stadium 974|974|Ras Abu Aboud|Container Stadium|Container", "Al Thumama Stadium|Al Thumama|Thumama", "Education City Stadium|Education City|Education Stadium|Education",
    "Ahmad bin Ali Stadium|Ahmad bin Ali|Al Rayyan Stadium|Al Rayyan", "Al Janoub Stadium|Al Janoub|Al Wakrah Stadium|Al Wakrah|Al-Wakrah Stadium",
  ]),
  q("st-euro-2024", "stadiums", 2, "Name a stadium that hosted matches at Euro 2024.", [
    "Allianz Arena|Munich Football Arena|Fussball Arena Munchen", "Olympiastadion Berlin|Berlin Olympic Stadium|Olympiastadion",
    "Signal Iduna Park|Westfalenstadion|BVB Stadion Dortmund|Dortmund BVB Stadion", "Veltins-Arena|Veltins Arena|Arena AufSchalke|Arena Gelsenkirchen",
    "Volksparkstadion|Hamburg Volksparkstadion", "Merkur Spiel-Arena|Dusseldorf Arena|Düsseldorf Arena|Esprit Arena",
    "RheinEnergieStadion|Cologne Stadium|Köln Stadium|Koln Stadium", "Deutsche Bank Park|Frankfurt Arena|Waldstadion|Commerzbank-Arena",
    "MHPArena|Stuttgart Arena|Mercedes-Benz Arena|Neckarstadion|MHP Arena", "Red Bull Arena|Leipzig Stadium|Zentralstadion",
  ]),
  q("st-brazil-2014", "stadiums", 3, "Name a stadium that hosted matches at the 2014 World Cup in Brazil.", [
    "Maracanã|Maracana", "Mineirão|Mineirao|Estádio Mineirão", "Arena Corinthians|Itaquerão|Itaquerao|Neo Química Arena|Neo Quimica Arena",
    "Estádio Nacional Mané Garrincha|Mane Garrincha|Estadio Nacional Mane Garrincha|Brasilia", "Castelão|Castelao|Arena Castelao",
    "Arena Fonte Nova|Fonte Nova", "Beira-Rio|Beira Rio|Estadio Beira-Rio", "Arena Pernambuco", "Arena das Dunas",
    "Arena da Amazônia|Arena da Amazonia|Arena Amazonia", "Arena Pantanal", "Arena da Baixada|Ligga Arena",
  ]),
  q("st-euro-96", "stadiums", 3, "Name an English ground that hosted matches at Euro 96.", [
    "Wembley|Wembley Stadium|Old Wembley", "Old Trafford", "Anfield", "Villa Park", "St James' Park|St James Park",
    "Elland Road", "Hillsborough", "City Ground",
  ]),
  q("st-pl-2526", "stadiums", 1, "Name the home stadium of a club in the 2025–26 Premier League.", [
    "Old Trafford|Theatre of Dreams", "Anfield", "Emirates Stadium|Emirates", "Etihad Stadium|Etihad|City of Manchester Stadium",
    "Stamford Bridge|The Bridge", "Tottenham Hotspur Stadium|New White Hart Lane", "St James' Park|St James Park",
    "Villa Park", "London Stadium|Olympic Stadium London", "Molineux|Molineux Stadium", "Selhurst Park",
    "Elland Road", "Craven Cottage", "City Ground", "Amex Stadium|American Express Stadium|Falmer Stadium|Amex",
    "Stadium of Light", "Turf Moor", "Gtech Community Stadium|Brentford Community Stadium|Gtech",
    "Vitality Stadium|Dean Court", "Hill Dickinson Stadium|Everton Stadium|Bramley-Moore Dock|Bramley Moore Dock",
  ]),
  q("st-london-grounds", "stadiums", 2, "Name a current or former home ground of a London club that has played in the Premier League.", [
    "Stamford Bridge|The Bridge", "Emirates Stadium|Emirates", "Tottenham Hotspur Stadium", "Highbury|Arsenal Stadium",
    "White Hart Lane", "London Stadium|Olympic Stadium London", "Boleyn Ground|Upton Park", "Craven Cottage", "Selhurst Park",
    "Wembley|Wembley Stadium", "Gtech Community Stadium|Brentford Community Stadium|Gtech", "Griffin Park",
    "Loftus Road|Kiyan Prince Foundation Stadium", "The Valley", "Plough Lane",
  ]),
];
