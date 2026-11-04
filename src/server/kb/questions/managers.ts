import "server-only";
import { q } from "../types";

export const managers = [
  q("mg-ucl-winning-managers", "managers", 2, "Which manager has won the Champions League? (1993–2025)", [
    "Carlo Ancelotti|Ancelotti|Carletto", "Pep Guardiola|Guardiola|Pep|Josep Guardiola", "Zinedine Zidane",
    "José Mourinho|Mourinho|Jose Mourinho|The Special One", "Jürgen Klopp|Klopp|Jurgen Klopp", "Alex Ferguson|Sir Alex Ferguson|Ferguson|Fergie",
    "Luis Enrique", "Rafael Benítez|Benitez|Rafa Benitez|Rafa Benítez", "Hansi Flick|Flick", "Thomas Tuchel|Tuchel",
    "Jupp Heynckes|Heynckes", "Vicente del Bosque|Del Bosque", "Frank Rijkaard|Rijkaard", "Louis van Gaal|Van Gaal",
    "Ottmar Hitzfeld|Hitzfeld", "Fabio Capello|Capello", "Roberto Di Matteo|Di Matteo", "Raymond Goethals|Goethals",
  ]),
  q("mg-wc-winning-managers", "managers", 3, "Which manager has won the men's World Cup? (1930–2022)", [
    "Lionel Scaloni|Scaloni", "Didier Deschamps|Deschamps", "Joachim Löw|Low|Jogi Low|Joachim Low|Jogi Löw",
    "Vicente del Bosque|Del Bosque", "Marcello Lippi|Lippi", "Luiz Felipe Scolari|Scolari|Big Phil|Felipão|Felipao",
    "Aimé Jacquet|Jacquet|Aime Jacquet", "Carlos Alberto Parreira|Parreira", "Franz Beckenbauer",
    "Carlos Bilardo|Bilardo", "Enzo Bearzot|Bearzot", "César Luis Menotti|Menotti|Cesar Luis Menotti",
    "Helmut Schön|Schon|Helmut Schon", "Mário Zagallo|Zagallo|Mario Zagallo", "Alf Ramsey|Sir Alf Ramsey|Ramsey",
    "Aymoré Moreira|Aymore Moreira", "Vicente Feola|Feola", "Sepp Herberger|Herberger", "Juan López Fontana|Juan Lopez|Juan López",
    "Vittorio Pozzo|Pozzo", "Alberto Suppici|Suppici",
  ]),
  q("mg-euro-winning-managers", "managers", 3, "Which manager has won the men's European Championship? (1960–2024)", [
    "Luis de la Fuente|De la Fuente", "Roberto Mancini|Mancini", "Fernando Santos|Santos", "Vicente del Bosque|Del Bosque",
    "Luis Aragonés|Aragones|Luis Aragones", "Otto Rehhagel|Rehhagel|King Otto", "Roger Lemerre|Lemerre",
    "Berti Vogts|Vogts", "Richard Møller Nielsen|Moller Nielsen|Richard Moller Nielsen", "Rinus Michels|Michels",
    "Michel Hidalgo|Hidalgo", "Jupp Derwall|Derwall", "Václav Ježek|Jezek|Vaclav Jezek", "Helmut Schön|Schon|Helmut Schon",
    "Ferruccio Valcareggi|Valcareggi", "José Villalonga|Villalonga|Jose Villalonga", "Gavriil Kachalin|Kachalin",
  ]),
  q("mg-england-managers", "managers", 2, "Who has managed the England men's national team? Caretakers count.", [
    "Gareth Southgate|Southgate", "Thomas Tuchel|Tuchel", "Sven-Göran Eriksson|Sven|Eriksson|Sven Goran Eriksson",
    "Fabio Capello|Capello", "Roy Hodgson|Hodgson", "Alf Ramsey|Sir Alf Ramsey|Ramsey", "Bobby Robson|Sir Bobby Robson",
    "Terry Venables|Venables|El Tel", "Glenn Hoddle|Hoddle", "Kevin Keegan", "Steve McClaren|McClaren",
    "Sam Allardyce|Allardyce|Big Sam", "Graham Taylor", "Don Revie|Revie", "Ron Greenwood|Greenwood",
    "Lee Carsley|Carsley", "Stuart Pearce|Pearce", "Peter Taylor", "Howard Wilkinson|Wilkinson",
    "Joe Mercer|Mercer", "Walter Winterbottom|Winterbottom",
  ]),
  q("mg-man-utd", "managers", 2, "Who has managed Manchester United since 1945? Interim spells count.", [
    "Alex Ferguson|Sir Alex Ferguson|Ferguson|Fergie", "Matt Busby|Sir Matt Busby|Busby", "José Mourinho|Mourinho|Jose Mourinho",
    "Ole Gunnar Solskjær|Solskjaer|Ole|Ole Gunnar Solskjaer", "Louis van Gaal|Van Gaal", "David Moyes|Moyes",
    "Erik ten Hag|Ten Hag", "Ruben Amorim|Amorim|Rúben Amorim", "Ralf Rangnick|Rangnick", "Ron Atkinson|Big Ron|Atkinson",
    "Tommy Docherty|Docherty|The Doc", "Dave Sexton|Sexton", "Frank O'Farrell|OFarrell|O'Farrell",
    "Wilf McGuinness|McGuinness", "Ryan Giggs|Giggs", "Michael Carrick|Carrick", "Ruud van Nistelrooy",
  ]),
  q("mg-real-madrid", "managers", 3, "Who managed Real Madrid between 2000 and 2025? Interim spells count.", [
    "Zinedine Zidane", "Carlo Ancelotti|Ancelotti|Carletto", "José Mourinho|Mourinho|Jose Mourinho",
    "Rafael Benítez|Benitez|Rafa Benitez|Rafa Benítez", "Vicente del Bosque|Del Bosque", "Fabio Capello|Capello",
    "Manuel Pellegrini|Pellegrini", "Julen Lopetegui|Lopetegui", "Santiago Solari|Solari", "Xabi Alonso",
    "Bernd Schuster|Schuster", "Juande Ramos", "Carlos Queiroz|Queiroz", "Vanderlei Luxemburgo|Luxemburgo",
    "José Antonio Camacho|Camacho|Jose Antonio Camacho", "Juan Ramón López Caro|Lopez Caro|Juan Ramon Lopez Caro",
    "Mariano García Remón|Garcia Remon|Mariano Garcia Remon",
  ]),
  q("mg-pl-winners", "managers", 1, "Which manager has won the Premier League? (up to 2024–25)", [
    "Alex Ferguson|Sir Alex Ferguson|Ferguson|Fergie", "Pep Guardiola|Guardiola|Pep|Josep Guardiola",
    "José Mourinho|Mourinho|Jose Mourinho|The Special One", "Arsène Wenger|Wenger|Arsene Wenger", "Jürgen Klopp|Klopp|Jurgen Klopp",
    "Arne Slot|Slot", "Claudio Ranieri|Ranieri|Tinkerman", "Carlo Ancelotti|Ancelotti|Carletto", "Antonio Conte|Conte",
    "Roberto Mancini|Mancini", "Manuel Pellegrini|Pellegrini", "Kenny Dalglish|King Kenny|Dalglish",
  ]),
  q("mg-barcelona", "managers", 2, "Who has managed FC Barcelona since 1988? Interim spells count.", [
    "Pep Guardiola|Guardiola|Pep|Josep Guardiola", "Johan Cruyff", "Luis Enrique", "Frank Rijkaard|Rijkaard",
    "Hansi Flick|Flick", "Xavi", "Ernesto Valverde|Valverde", "Ronald Koeman|Koeman", "Tito Vilanova|Vilanova",
    "Louis van Gaal|Van Gaal", "Bobby Robson|Sir Bobby Robson", "Gerardo Martino|Tata Martino|Martino",
    "Quique Setién|Setien|Quique Setien", "Carles Rexach|Rexach|Charly Rexach", "Lorenzo Serra Ferrer|Serra Ferrer",
    "Radomir Antić|Antic|Radomir Antic", "Sergi Barjuán|Barjuan|Sergi Barjuan|Sergi", "Jordi Roura|Roura",
  ]),
  q("mg-chelsea", "managers", 2, "Who managed Chelsea between 2000 and 2025? Interim spells count.", [
    "José Mourinho|Mourinho|Jose Mourinho|The Special One", "Carlo Ancelotti|Ancelotti|Carletto", "Antonio Conte|Conte",
    "Thomas Tuchel|Tuchel", "Frank Lampard", "Roberto Di Matteo|Di Matteo", "Maurizio Sarri|Sarri",
    "Mauricio Pochettino|Pochettino|Poch", "Enzo Maresca|Maresca", "Claudio Ranieri|Ranieri|Tinkerman",
    "Graham Potter|Potter", "Rafael Benítez|Benitez|Rafa Benitez|Rafa Benítez", "Guus Hiddink|Hiddink",
    "Luiz Felipe Scolari|Scolari|Big Phil|Felipão|Felipao", "André Villas-Boas|Villas-Boas|AVB|Andre Villas Boas",
    "Avram Grant|Grant", "Gianluca Vialli|Vialli", "Ray Wilkins|Wilkins", "Bruno Saltor|Saltor",
  ]),
  q("mg-liverpool", "managers", 2, "Who has managed Liverpool since 1959? Caretakers count.", [
    "Jürgen Klopp|Klopp|Jurgen Klopp", "Bill Shankly|Shankly", "Bob Paisley|Paisley", "Kenny Dalglish|King Kenny|Dalglish",
    "Rafael Benítez|Benitez|Rafa Benitez|Rafa Benítez", "Arne Slot|Slot", "Gérard Houllier|Houllier|Gerard Houllier",
    "Brendan Rodgers|Rodgers", "Roy Hodgson|Hodgson", "Graeme Souness|Souness", "Roy Evans|Evans",
    "Joe Fagan|Fagan", "Ronnie Moran|Moran", "Phil Thompson",
  ]),
  q("mg-arsenal", "managers", 1, "Who has managed Arsenal since 1986? Caretaker and interim spells count.", [
    "Arsène Wenger|Wenger|Arsene Wenger", "Mikel Arteta|Arteta", "George Graham|Graham", "Unai Emery|Emery",
    "Bruce Rioch|Rioch", "Freddie Ljungberg|Ljungberg", "Stewart Houston|Houston", "Pat Rice|Rice",
  ]),
  q("mg-player-and-manager-ucl", "managers", 3, "Who won the European Cup / Champions League as both a player and a manager?", [
    "Zinedine Zidane", "Pep Guardiola|Guardiola|Pep|Josep Guardiola", "Carlo Ancelotti|Ancelotti|Carletto",
    "Johan Cruyff", "Frank Rijkaard|Rijkaard", "Giovanni Trapattoni|Trapattoni|Trap", "Miguel Muñoz|Munoz|Miguel Munoz",
  ]),
  q("mg-ancelotti-clubs", "managers", 2, "Carlo Ancelotti has managed all over. Which club or national team? (up to 2025)", [
    "Real Madrid", "AC Milan", "Chelsea", "Bayern Munich", "Paris Saint-Germain", "Juventus", "Napoli",
    "Everton|Toffees", "Brazil", "Parma", "Reggiana|AC Reggiana",
  ]),
  q("mg-mourinho-clubs", "managers", 2, "Which club has José Mourinho managed? (up to 2025)", [
    "Chelsea", "Real Madrid", "Inter", "Manchester United", "Porto", "Tottenham Hotspur", "AS Roma",
    "Fenerbahçe", "Benfica", "União de Leiria|Uniao de Leiria|Leiria|UD Leiria",
  ]),
  q("mg-ranieri-teams", "managers", 3, "Claudio Ranieri has managed a lot of teams. Pick a club or national team.", [
    "Leicester City", "Chelsea", "AS Roma", "Juventus", "Valencia", "Inter", "Napoli", "Fiorentina",
    "AS Monaco", "Atlético Madrid", "Cagliari", "Parma", "Fulham|Cottagers", "Watford|Hornets", "Sampdoria",
    "FC Nantes", "Greece", "Vigor Lamezia|Lamezia", "Campania Puteolana|Puteolana",
  ]),
];
