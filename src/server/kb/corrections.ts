/**
 * Hand-checked corrections to the Wikidata-built banks (daily-reserve.json and unlimited-bank.json), applied every
 * time a question is compiled, so the weekly rebuild can't undo them.
 *
 * - `add`: missing right answers, in the bank's own format ("Canonical|alias|…"). An existing canonical name gets the
 *   aliases instead of a duplicate (see withExtras).
 * - `remove`: canonical answers that are wrong (a Wikidata link that isn't a playing spell, a non-goalkeeper in a
 *   goalkeeper list…), matched without accents or case.
 *
 * Removing never takes points away: an answer already given keeps the key and the points it was marked with.
 * Each entry says why, so the next check can trust it.
 */
export const CORRECTIONS: Record<string, { add?: string[]; remove?: string[] }> = {
  // ---- 9 Nov 2026 check of the daily questions for 9–22 Nov ----
  "ul-both-Q81888-Q18708": { add: ["Kenny Tete|Tete", "Calvin Bassey|Bassey"] },                         // Ajax & Fulham
  "ul-gk-Q104761": { add: ["Matej Kovář|Matej Kovar|Kovar|Kovář", "Ramazan Özcan|Ramazan Ozcan|Özcan|Ozcan"] },                                       // Leverkusen keeper since 2023
  "ul-both-Q8682-Q2052": { remove: ["Mohamed Sissoko"] },                                                  // never played for Real Madrid
  "ul-gk-Q134241": { add: ["Timon Wellenreuther|Wellenreuther", "Ofir Marciano|Marciano"], remove: ["Royston Drenthe"] },           // Drenthe is a winger
  "ul-intl-Q131785-Q18708": { add: ["Joachim Andersen|Andersen"] },                                        // Denmark, Fulham 2020–21 and 2025–
  "ul-both-Q15799-Q38568": { add: ["Lucas Pratto|Pratto", "Giuliano Galoppo|Galoppo"] },                  // River Plate & São Paulo
  "ul-gk-Q8701": { add: ["Jan Oblak|Oblak", "Ivo Grbić|Ivo Grbic|Grbic|Grbić"] },                                                             // Atlético keeper since 2014
  "ul-both-Q2739-Q17479": { add: ["Gerson|Gérson"] },                                                      // Roma 2016–18, Flamengo
  "ul-both-Q495299-Q32494": { add: ["Kaan Ayhan|Ayhan"] },                                                 // Schalke, Galatasaray 2023–
  "ul-intl-Q163534-Q4512": { add: ["Saša Kalajdžić|Sasa Kalajdzic|Kalajdzic|Kalajdžić"] },                // Austria, Stuttgart 2019–22
  "ul-both-Q483020-Q10329": { add: ["Sergio Ramos|Ramos"] },                                               // Sevilla, PSG 2021–23
  "ul-gk-Q80964": { add: ["Weverton", "Marcelo Lomba|Lomba", "Carlos Miguel"] },                                            // Palmeiras keepers
  "ul-intl-Q676899-Q8701": { add: ["Giacomo Raspadori|Raspadori"] },                                       // Italy, Atlético 2025–
  "ul-intl-Q184387-Q18732": { add: ["Mohamed Elyounoussi|Elyounoussi"] },                                  // Norway, Southampton 2018–22
  "ul-intl-Q47050-Q18656": { add: ["Tyrell Malacia|Malacia"] },                                            // Netherlands, Man Utd 2022–
  // ---- 9 Nov 2026, step 2: right answers players typed in Unlimited that the bank didn't have ----
  "ul-both-Q18716-Q19467": { add: ["Andros Townsend|Townsend"] },                                          // Newcastle 2016, Palace 2016–21
  "ul-gk-Q15789": { add: ["Jonas Urbig|Urbig"] },                                                          // Bayern keeper since 2025
  "ul-gk-Q19593": { add: ["Ross Doohan|Doohan", "Scott Bain", "Viljami Sinisalo|Sinisalo", "Dorus de Vries", "Conor Hazard|Hazard"] },                                                         // Celtic keeper
  "ul-gk-Q2609": { add: ["Christos Mandas|Mandas", "Ivan Provedel|Provedel", "Luigi Sepe|Sepe", "Guido Guerrieri|Guerrieri", "Felice Pulici|Pulici"] },                                                      // Lazio keeper since 2023
  "ul-gk-Q41420": { add: ["Alexander Meyer|Meyer"] },                                                      // Dortmund keeper since 2022
  "ul-gk-Q8723": { add: ["Álvaro Vallés|Alvaro Valles|Valles|Vallés", "Rui Silva", "Dani Martín|Dani Martin"] },                                    // Betis keeper since 2024
  "ul-gk-Q2052": { add: ["Pietro Terracciano|Terracciano"] },                                              // Fiorentina keeper 2019–25
  // ---- 9 Nov 2026, step 4: goalkeepers Wikidata lists without a position (checked club by club) ----
  "ul-gk-Q8682": { add: ["Fran González|Fran Gonzalez"], remove: ["Royston Drenthe", "Julio Iglesias", "Jorge Campos"] }, // Real Madrid: Drenthe is a winger, Iglesias was youth/reserves only, Campos never played there
  "ul-gk-Q18656": { add: ["Altay Bayındır|Altay Bayindir|Bayindir|Bayındır|Altay", "Lee Grant"] }, // Manchester United
  "ul-gk-Q1130849": { add: ["Vitězslav Jaroš|Vitezslav Jaros|Jaros|Jaroš"] }, // Liverpool
  "ul-gk-Q1422": { add: ["Alexander Manninger|Alex Manninger|Manninger"] }, // Juventus
  "ul-gk-Q1543": { add: ["Antonio Mirante|Mirante", "Marco Sportiello|Sportiello"] }, // AC Milan
  "ul-gk-Q631": { add: ["Samir Handanović|Samir Handanovic|Handanovic|Handanović|Handanovič"] }, // Inter
  "ul-gk-Q9617": { add: ["Alexander Manninger|Alex Manninger|Manninger", "Karl Hein|Karl Jakob Hein"] }, // Arsenal
  "ul-gk-Q9616": { add: ["Đorđe Petrović|Djordje Petrovic|Dorde Petrovic|Petrovic|Petrović"] }, // Chelsea (Emiliano Martínez joined in Aug 2026: right)
  "ul-gk-Q81888": { add: ["Remko Pasveer|Pasveer", "Diant Ramaj|Ramaj", "Jay Gorter|Gorter", "Kjell Scherpen|Scherpen", "Vitězslav Jaroš|Vitezslav Jaros|Jaros|Jaroš"] }, // Ajax (ter Stegen on loan since Aug 2026, Krul on loan 2016–17: right)
  "ul-gk-Q2739": { add: ["Mile Svilar|Svilar", "Pau López|Pau Lopez"] }, // Roma
  "ul-gk-Q2641": { add: ["Vanja Milinković-Savić|Vanja Milinkovic-Savic|Milinkovic-Savic|Milinković-Savić|Vanja Milinkovic"] }, // Napoli
  "ul-gk-Q5794": { add: ["Mark Travers|Travers", "Andy Lonergan|Lonergan"], remove: ["Royston Drenthe"] }, // Everton: Drenthe is a winger
  "ul-gk-Q18711": { add: ["Robin Olsen", "Joe Gauci|Gauci", "Marco Bizot|Bizot"] }, // Aston Villa (Zion Suzuki joined in Aug 2026: right)
  "ul-gk-Q18747": { add: ["Mads Hermansen|Hermansen", "Wes Foderingham|Foderingham"] }, // West Ham United
  "ul-gk-Q18741": { add: ["Alfie Whiteman|Whiteman"] }, // Tottenham Hotspur
  "ul-gk-Q128446": { add: ["Agustín Marchesín|Agustin Marchesin|Marchesin|Marchesín", "Cláudio Ramos|Claudio Ramos", "Samuel Portugal"] }, // Porto
  "ul-gk-Q131499": { add: ["Jan Oblak|Oblak", "Samuel Soares", "Bruno Varela"], remove: ["Enzo Nicolás Pérez"] }, // Benfica: Pérez is a midfielder
  "ul-gk-Q75729": { add: ["Vladan Kovačević|Vladan Kovacevic|Kovacevic|Kovačević", "Rui Silva", "Romain Salin|Salin"] }, // Sporting CP
  "ul-gk-Q19597": { add: ["Jack Butland|Butland"] }, // Rangers
  "ul-gk-Q19481": { add: ["Danny Ward", "Mads Hermansen|Hermansen", "Jakub Stolarczyk|Stolarczyk"] }, // Leicester City
  "ul-gk-Q18732": { add: ["Alex McCarthy|McCarthy", "Joe Lumley|Lumley", "Angus Gunn", "Willy Caballero|Caballero"], remove: ["Agustín Delgado"] }, // Southampton: Delgado is a striker
  "ul-gk-Q18736": { add: ["Joe Bursik|Bursik", "Mark Travers|Travers", "Viktor Johansson"] }, // Stoke City
  "ul-gk-Q1128631": { add: ["Lucas Perri|Perri", "Felix Wiedwald|Wiedwald", "Jamal Blackman|Blackman", "Joel Robles", "Michael Zetterer|Zetterer"] }, // Leeds United
  "ul-gk-Q19490": { add: ["Ethan Horvath|Horvath", "Carlos Miguel"] }, // Nottingham Forest
  "ul-gk-Q19500": { add: ["José Sá|Jose Sa", "Sam Johnstone|Johnstone", "Tom King"] }, // Wolverhampton Wanderers
  "ul-gk-Q19467": { add: ["Jack Butland|Butland", "Joe Whitworth|Whitworth", "Remi Matthews", "Matt Turner", "Kevin Miller", "Walter Benítez|Walter Benitez|Benitez|Benítez"] }, // Crystal Palace
  "ul-gk-Q18744": { add: ["Alex Palmer", "Josh Griffiths", "Joe Wildsmith|Wildsmith", "David Button"] }, // West Bromwich Albion
  "ul-gk-Q18739": { add: ["Anthony Patterson|Patterson", "Lee Burge"] }, // Sunderland
  "ul-gk-Q2714": { add: ["Ben Hamer|Hamer", "Maduka Okoye|Okoye"] }, // Watford
  "ul-gk-Q19453": { add: ["Bart Verbruggen|Verbruggen", "Carl Rushworth|Rushworth", "Tom McGill"] }, // Brighton & Hove Albion
  "ul-gk-Q19446": { add: ["Aynsley Pears|Pears", "Jayson Leutwiler|Leutwiler"] }, // Blackburn Rovers
  "ul-gk-Q19451": { add: ["Ben Alnwick|Alnwick", "Remi Matthews", "Joel Dixon"] }, // Bolton Wanderers
  "ul-gk-Q12297": { add: ["Luiz Júnior|Luiz Junior"] }, // Villarreal
  "ul-gk-Q10333": { add: ["Cristian Rivero"], remove: ["Enzo Nicolás Pérez"] }, // Valencia: Pérez is a midfielder
  "ul-gk-Q8749": { add: ["Sergio Álvarez|Sergio Alvarez", "Agustín Marchesín|Agustin Marchesin|Marchesin|Marchesín"] }, // Celta Vigo
  "ul-gk-Q8780": { add: ["Ángel Fortuño|Angel Fortuño|Fortuño|Fortuno"] }, // Espanyol
  "ul-gk-Q101959": { add: ["Jonas Omlin|Omlin"] }, // Borussia Mönchengladbach
  "ul-gk-Q38245": { add: ["Frederik Rønnow|Frederik Ronnow|Rønnow|Ronnow", "Kauã Santos|Kaua Santos", "Jens Grahl|Grahl", "Michael Zetterer|Zetterer"] }, // Eintracht Frankfurt
  "ul-gk-Q101859": { add: ["Pavao Pervan|Pervan", "Niklas Klinger"] }, // VfL Wolfsburg
  "ul-gk-Q51976": { add: ["Jiří Pavlenka|Jiri Pavlenka|Pavlenka", "Mio Backhaus|Backhaus"] }, // Werder Bremen
  "ul-gk-Q32494": { add: ["Martin Fraisl|Fraisl", "Justin Heekeren|Heekeren"] }, // Schalke 04
  "ul-gk-Q4512": { add: ["Florian Müller|Florian Muller|Florian Mueller", "Stefan Drljača|Stefan Drljaca|Drljaca|Drljača"] }, // VfB Stuttgart
  "ul-gk-Q102720": { add: ["Marcel Lotka|Lotka"] }, // Hertha BSC
  "ul-gk-Q104770": { add: ["Jonas Urbig|Urbig"] }, // 1. FC Köln
  "ul-gk-Q702455": { add: ["Janis Blaswich|Blaswich", "Maarten Vandevoordt|Vandevoordt"] }, // RB Leipzig
  "ul-gk-Q1886": { add: ["Marco Carnesecchi|Carnesecchi"] }, // Atalanta
  "ul-gk-Q1457": { add: ["Nicola Ravaglia"] }, // Sampdoria
  "ul-gk-Q2693": { add: ["Leandro Chichizola|Chichizola", "Edoardo Corvi|Corvi"] }, // Parma
  "ul-gk-Q2768": { add: ["Alberto Paleari|Paleari", "Luca Gemello|Gemello"] }, // Torino
  "ul-gk-Q2798": { add: ["Maduka Okoye|Okoye", "Marco Silvestri|Silvestri", "Samir Handanović|Samir Handanovic|Handanovic|Handanović|Handanovič"] }, // Udinese
  "ul-gk-Q132885": { add: ["Pau López|Pau Lopez", "Rubén Blanco|Ruben Blanco", "Simon Ngapandouetnbu|Ngapandouetnbu", "Jeffrey de Lange"] }, // Marseille
  "ul-gk-Q704": { add: ["Julian Pollersbeck|Pollersbeck", "Lucas Perri|Perri", "Rémy Descamps|Remy Descamps|Descamps"] }, // Lyon
  "ul-gk-Q180305": { add: ["Philipp Köhn|Philipp Kohn|Köhn|Kohn", "Radosław Majecki|Radoslaw Majecki|Majecki"] }, // Monaco
  "ul-gk-Q19516": { add: ["Berke Özer|Berke Ozer", "Leo Jardim|Léo Jardim"] }, // Lille
  "ul-gk-Q11938": { add: ["Walter Benítez|Walter Benitez|Benitez|Benítez", "Lars Unnerstall|Unnerstall", "Joël Drommel|Joel Drommel|Drommel", "Matěj Kovář|Matej Kovar|Kovar|Kovář"] }, // PSV Eindhoven
  "ul-gk-Q495299": { add: ["Uğurcan Çakır|Ugurcan Cakir|Ugurcan|Uğurcan|Çakır|Cakir", "Batuhan Şen|Batuhan Sen", "Okan Kocuk|Kocuk"] }, // Galatasaray
  "ul-gk-Q172567": { add: ["Ersin Destanoğlu|Ersin Destanoglu|Destanoglu|Destanoğlu", "Utku Yuvakuran|Yuvakuran", "Devis Vásquez|Devis Vasquez"] }, // Beşiktaş
  "ul-gk-Q187528": { add: ["Bart Verbruggen|Verbruggen", "Mile Svilar|Svilar"] }, // Anderlecht
  "ul-gk-Q29112": { add: ["Aleksandr Selikhov|Alexander Selikhov|Selikhov"] }, // Spartak Moscow
  "ul-gk-Q173009": { add: ["Milan Borjan|Borjan"] }, // Red Star Belgrade
  "ul-gk-Q15799": { add: ["Santiago Beltrán|Santiago Beltran", "Jeremías Ledesma|Jeremias Ledesma"], remove: ["Turgay Şeren"] }, // River Plate: Şeren never played there
  "ul-gk-Q170703": { add: ["Agustín Marchesín|Agustin Marchesin|Marchesin|Marchesín", "Marcos Díaz|Marcos Diaz"] }, // Boca Juniors
  "ul-gk-Q17479": { add: ["Agustín Rossi|Agustin Rossi", "Hugo Souza", "Gabriel Batista", "Felipe"] }, // Flamengo
  "ul-gk-Q35933": { add: ["Cássio|Cassio|Cássio Ramos|Cassio Ramos", "Hugo Souza", "Carlos Miguel", "Matheus Donelli|Donelli", "Ronaldo Giovanelli", "Júlio César|Julio Cesar", "Felipe"] }, // Corinthians
  "ul-gk-Q38568": { add: ["Rafael", "Tiago Volpi|Volpi", "Jandrei", "Sidão|Sidao", "Denis"] }, // São Paulo
  "ul-gk-Q80955": { add: ["João Paulo|Joao Paulo", "Vladimir", "Vanderlei", "Gabriel Brazão|Gabriel Brazao|Brazão|Brazao", "John"] }, // Santos
  "ul-gk-Q482764": { add: ["Bento"] }, // Al Nassr
  "ul-gk-Q179075": { add: ["Valentyn Morhun|Morhun"] }, // Dynamo Kyiv
  "ul-gk-Q172969": { add: ["Kiril Fesyun|Kyrylo Fesiun|Fesyun"] }, // Shakhtar Donetsk
  "ul-gk-Q10329": { add: ["Fran González|Fran Gonzalez"] }, // Sevilla
  "ul-gk-Q176371": { remove: ["Leonid Slutsky"] }, // CSKA: Slutsky was the coach
  // ---- 9 Nov 2026, step 4: "played for both" and international lists in the daily reserve ----
  "ul-both-Q8682-Q483020": { add: ["Sergio Ramos|Ramos"] },                                               // Real Madrid, PSG 2021–23
  "ul-intl-Q166776-Q9616": { add: ["Roméo Lavia|Romeo Lavia|Lavia"] },                                     // Belgium, Chelsea 2023–
  "ul-both-Q8682-Q18741": { add: ["Sergio Reguilón|Sergio Reguilon|Reguilón|Reguilon"] },                 // Real Madrid, Spurs 2020–24
  "ul-intl-Q83459-Q9616": { add: ["Estêvão|Estevao|Estêvão Willian|Estevao Willian"] },                   // Brazil, Chelsea 2025–
  "ul-intl-Q47774-Q15789": { add: ["Michael Olise|Michaël Olise|Olise"] }, // France, Bayern 2024–
  "ul-intl-Q42267-Q483020": { add: ["Sergio Ramos|Ramos"] }, // Spain, PSG 2021–23
  "ul-both-Q9616-Q2052": { add: ["Marcos Alonso"] }, // Fiorentina 2013–16, Chelsea 2016–22
  "ul-intl-Q170566-Q4512": { add: ["Hiroki Itō|Hiroki Ito"] }, // Japan, Stuttgart 2021–24
  "ul-both-Q81888-Q495299": { add: ["Davinson Sánchez|Davinson Sanchez"] }, // Ajax 2016–17, Galatasaray 2023–
  "ul-intl-Q83459-Q172969": { add: ["Taison|Taison Freda"] }, // Brazil, Shakhtar 2013–21
  "ul-intl-Q83459-Q81888": { add: ["Antony|Antony dos Santos"] }, // Brazil, Ajax 2020–22
  "ul-intl-Q170566-Q19593": { add: ["Reo Hatate|Hatate"] }, // Japan, Celtic 2022–
  "ul-intl-Q181930-Q19481": { add: ["Kelechi Iheanacho|Iheanacho"] }, // Nigeria, Leicester 2017–24
};

/**
 * Shown names that Wikidata vandalism replaced (English labels like "Valentín morón" for Lucas Paquetá). Applied to
 * every bank question before anything else; the rarity readership moves with the name.
 */
export const RENAMED: Record<string, string> = {
  "Valentín morón": "Lucas Paquetá",
  "Frédéric baldi": "Frédéric Kanouté",
  "gabriel putita del leon": "Gabriel Paulista",
  "nisola gaitani": "Nicolás Gaitán",
  "elpisha": "Joaquín",
  "Zé cuscuz da pimba": "Warley",
  "don panini": "Carlo Parola",
  "julio tronco de león": "Julio César de León",
  "Umut burugudut bulut": "Umut Bulut",
  "Takuma ano": "Takuma Asano",
  "Andrcu Onana": "André Onana",
  "Antonio Mirante el flecheiro": "Antonio Mirante",
  "Cássio Bramitos": "Cássio",
  "Johnny MaloCuliaoHerrera": "Johnny Herrera",
  "João Moutinh0": "João Moutinho",
  "Fabián Rinaudo papá de Almafria de Las Rosas": "Fabián Rinaudo",
  "Rafael Márquez El piojo": "Rafael Márquez",
  "Lautaro leguizamon": "Lucas Ontivero",
  "Guido nahuel Vadalá": "Guido Vadalá",
  "Ángel Amadeo labruna": "Ángel Labruna",
  "Alfredito Olivas": "Alfredo Talavera",
  "Roman Bucaran": "Beder Caicedo",
  "Juan Mata Pata": "Juan Mata",
  "Marc Hagit Cucurella": "Marc Cucurella",
  "Miguel Ángel Pérez Pilipiux": "Miguel Ángel Pérez",
  "Lucas El Oso Pratto": "Lucas Pratto",
  "Mamadou Niang Babacar Ndiaye": "Mamadou Niang",
};

/**
 * Club links Wikidata has wrong for a player (a youth spell, a namesake, a plain mistake): the player is dropped
 * from every bank question about that club. Only for links checked to be wrong; recent transfers are real far more
 * often than they look (the banks know summer 2026), so active players are checked on the web first.
 */
export const WRONG_LINKS: Record<string, string[]> = {
  "Mohamed Sissoko": ["Real Madrid"], // Valencia, Liverpool, Juventus, PSG, Fiorentina: never Real Madrid
  "Pedro Porro": ["Barcelona"], // Girona, Valladolid, Man City, Sporting, Tottenham: only linked with Barcelona (report, 13 Nov 2026)
};

/**
 * Aliases from Wikidata vandalism: insults, jokes and other people's names (typing "claudio bravo" credited Kenneth
 * Vermeer). Dropped from every bank answer, matched without accents or case.
 */
export const JUNK_ALIASES = [
  "El culion", "el putito neville", "sexoo al thiago", "donner kebab", "Haaland of temu", "el fracasado carrascal",
  "Anthony spiner", "claudio bravo", "Kostas Manolas y barcelona", "viajaba por cualquier mina", "tripié ,marido wilas",
  "miAu", "Frosen de los Bosques", "Daniel Bertoni un crack", "uno mas del monton", "indio klo", "Wesley El come trabas",
  "Tu pu", "Ramón posaaaa", "sTank t45", "Bombom.bon o bon", "Antonella Jara", "Wife: Milena Martínez", "Eleni",
  "Elustronco", "Borjameyang", "American Holand II", "El Ninfómano del Gol", "Papefanarefall", "bouwalouz", "El colador",
  "Calzon Alzado", "Zucudios", "Culote", "Luka Muženjak", "Tabare Silva", "Lean Fernandez", "Jose Luis Marti ooo",
  "Juan Ramon 123", "Pedri Gonzalez Lopez/Pedri poter", "NUEVE DOCE  BOY", "Conchita x2", "G10vanni", "G10", "M1T8",
  "Porti portigol El yerno", "Mustafa the Grand", "Edgar Miguel lé", "Fábio Rochemback el cojo", "Antonio makakinho",
  "Anthony Lopes maresca", "Luciano Vietto matamoros", "Marouane tobbosi", "Wissam Ben ketser", "Antonio José Eltanga",
  "Frank Watson  Lampard", "chiquito cobos", "el ponpa", "el payo", "el mono", "Mono claut", "The killer", "the beast",
  "El merenguito", "Calva de oro", "The flying cat", "Pájaro\",  \"Tito", "Atilio Garcia  13", "KikeGol", "Lopelat",
];
