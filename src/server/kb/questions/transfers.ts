import "server-only";
import { q } from "../types";

export const transfers = [
  q("tr-rm-mu", "transfers", 2, "Name a player who has played for both Real Madrid and Manchester United.", [
    "Cristiano Ronaldo", "David Beckham", "Ruud van Nistelrooy", "Ángel Di María", "Casemiro", "Raphaël Varane",
    "Michael Owen", "Javier Hernández", "Gabriel Heinze|Heinze", "Sergio Reguilón", "Laurie Cunningham|Cunningham",
  ]),
  q("tr-barca-arsenal", "transfers", 2, "Name a player who has played for both Barcelona and Arsenal.", [
    "Thierry Henry", "Cesc Fàbregas", "Alexis Sánchez", "Pierre-Emerick Aubameyang", "Marc Overmars|Overmars",
    "Emmanuel Petit|Petit", "Giovanni van Bronckhorst", "Alexander Hleb|Hleb|Aliaksandr Hleb", "Thomas Vermaelen|Vermaelen",
    "Alex Song|Song", "Héctor Bellerín", "Sylvinho", "Denis Suárez",
  ]),
  q("tr-lfc-rm", "transfers", 2, "Name a player who has played for both Liverpool and Real Madrid.", [
    "Trent Alexander-Arnold", "Xabi Alonso", "Michael Owen", "Steve McManaman|McManaman|Macca", "Álvaro Arbeloa",
    "Fernando Morientes|Morientes", "Nicolas Anelka", "Jerzy Dudek|Dudek", "Nuri Şahin", "Antonio Núñez|Antonio Nunez|Nunez",
  ]),
  q("tr-milan-inter", "transfers", 2, "Name a player who has played for both AC Milan and Inter.", [
    "Zlatan Ibrahimović", "Ronaldo", "Andrea Pirlo", "Clarence Seedorf", "Hakan Çalhanoğlu", "Mario Balotelli|Balotelli",
    "Christian Vieri|Vieri|Bobo Vieri", "Hernán Crespo|Crespo|Hernan Crespo", "Roberto Baggio", "Giuseppe Meazza|Meazza",
    "Edgar Davids|Davids", "Antonio Cassano|Cassano", "Giampaolo Pazzini|Pazzini", "Sulley Muntari|Muntari",
    "Leonardo Bonucci|Bonucci", "Patrick Vieira|Vieira", "Christian Panucci|Panucci", "Matteo Darmian|Darmian", "Aldo Serena|Serena",
    "Francesco Acerbi|Acerbi", "Francesco Coco|Coco", "Dario Šimić|Simic|Dario Simic", "Cristian Brocchi|Brocchi",
    "Thomas Helveg|Helveg", "Taribo West|Taribo", // Inter 1997–99, Milan 2000–01
  ]),
  q("tr-barca-real", "transfers", 3, "Name a player who has played for both Barcelona and Real Madrid.", [
    "Luís Figo", "Ronaldo", "Samuel Eto'o", "Michael Laudrup|Laudrup", "Luis Enrique", "Javier Saviola|Saviola",
    "Bernd Schuster|Schuster", "Gheorghe Hagi|Hagi", "Robert Prosinečki|Prosinecki|Robert Prosinecki",
    "Alfonso Pérez|Alfonso Perez|Alfonso", "Albert Celades|Celades", "Luis Milla|Milla", "Ricardo Zamora|Zamora",
    "Josep Samitier|Samitier",
  ]),
  q("tr-chelsea-arsenal", "transfers", 2, "Name a player who has played for both Chelsea and Arsenal.", [
    "Cesc Fàbregas", "Ashley Cole", "Olivier Giroud|Giroud", "Petr Čech|Cech|Petr Cech", "Kai Havertz|Havertz",
    "Raheem Sterling|Sterling", "David Luiz", "Jorginho", "Willian", "Pierre-Emerick Aubameyang", "William Gallas|Gallas",
    "Nicolas Anelka", "Emmanuel Petit|Petit", "Noni Madueke|Madueke", "Kepa Arrizabalaga|Kepa", "Lassana Diarra|Lass Diarra",
    "Yossi Benayoun|Benayoun", "Alan Hudson", "George Graham", "John Hollins|Hollins", "Tommy Lawton|Lawton",
  ]),
  q("tr-ajax-barca", "transfers", 2, "Name a player who has played for both Ajax and Barcelona.", [
    "Johan Cruyff", "Frenkie de Jong|De Jong|Frenkie", "Luis Suárez", "Patrick Kluivert|Kluivert", "Zlatan Ibrahimović",
    "Ronald Koeman|Koeman", "Michael Laudrup|Laudrup", "Marc Overmars|Overmars", "Edgar Davids|Davids",
    "Frank de Boer", "Ronald de Boer", "Johan Neeskens|Neeskens", "Jari Litmanen|Litmanen", "Michael Reiziger|Reiziger",
    "Winston Bogarde|Bogarde", "Thomas Vermaelen|Vermaelen", "Jasper Cillessen|Cillessen", "Sergiño Dest|Dest|Sergino Dest",
  ]),
  q("tr-juve-real", "transfers", 3, "Name a player who has played for both Juventus and Real Madrid.", [
    "Cristiano Ronaldo", "Zinedine Zidane", "Gonzalo Higuaín", "Álvaro Morata", "Fabio Cannavaro", "Sami Khedira|Khedira",
    "Danilo", "Michael Laudrup|Laudrup", "Emerson|Emerson Ferreira da Rosa", "Luis del Sol|Del Sol",
    "Ángel Di María|Angel Di Maria|Di Maria|Di María",
  ]),
  q("tr-mci-mu", "transfers", 3, "Name a player who has played for both Manchester City and Manchester United.", [
    "Carlos Tevez|Tevez", "Denis Law", "Peter Schmeichel", "Andy Cole", "Owen Hargreaves|Hargreaves",
    "Brian Kidd|Kidd", "Billy Meredith|Meredith", "Sammy McIlroy|McIlroy", "Peter Barnes", "Wyn Davies",
    "John Gidman|Gidman",
  ]),
  q("tr-juve-inter", "transfers", 3, "Name a player who has played for both Juventus and Inter.", [
    "Zlatan Ibrahimović", "Roberto Baggio", "Andrea Pirlo", "Arturo Vidal|Vidal", "Patrick Vieira|Vieira",
    "Fabio Cannavaro", "Leonardo Bonucci|Bonucci", "Juan Cuadrado|Cuadrado", "Christian Vieri|Vieri|Bobo Vieri",
    "Edgar Davids|Davids", "Fabio Grosso|Grosso", "Kwadwo Asamoah|Asamoah", "Marco Tardelli|Tardelli",
    "Aldo Serena|Serena", "Pietro Anastasi|Anastasi",
  ]),
  q("tr-real-bayern", "transfers", 3, "Name a player who has played for both Real Madrid and Bayern Munich.", [
    "Toni Kroos", "Xabi Alonso", "Arjen Robben|Robben", "David Alaba|Alaba", "James Rodríguez", "Paul Breitner|Breitner",
    "Zé Roberto|Ze Roberto", "Álvaro Odriozola|Alvaro Odriozola|Odriozola",
  ]),
  q("tr-barca-bayern", "transfers", 3, "Name a player who has played for both Barcelona and Bayern Munich.", [
    "Robert Lewandowski", "Thiago Alcântara|Thiago|Thiago Alcantara", "Arturo Vidal|Vidal", "Philippe Coutinho|Coutinho",
    "João Cancelo|Cancelo|Joao Cancelo", "Mark Hughes|Sparky",
  ]),
  q("tr-world-record", "transfers", 3, "Name a player who was the subject of a world-record transfer fee (1970s onwards).", [
    "Neymar", "Cristiano Ronaldo", "Paul Pogba", "Gareth Bale", "Zinedine Zidane", "Luís Figo", "Kaká", "Ronaldo",
    "Diego Maradona", "Johan Cruyff", "Alan Shearer", "Christian Vieri|Vieri|Bobo Vieri", "Hernán Crespo|Crespo|Hernan Crespo",
    "Roberto Baggio", "Denílson|Denilson", "Gianluigi Lentini|Lentini", "Paolo Rossi", "Giuseppe Savoldi|Savoldi|Beppe Savoldi",
    "Ruud Gullit|Gullit",
  ]),
  q("tr-saudi-2023", "transfers", 2, "Name a player who joined a Saudi Pro League club during the big-name signing wave of Dec 2022 – Jan 2024.", [
    "Cristiano Ronaldo", "Neymar", "Karim Benzema", "Sadio Mané", "N'Golo Kanté", "Riyad Mahrez",
    "Roberto Firmino|Firmino|Bobby Firmino", "Jordan Henderson|Henderson|Hendo", "Fabinho", "Aleksandar Mitrović|Mitrovic|Aleksandar Mitrovic",
    "Rúben Neves|Ruben Neves", "Kalidou Koulibaly|Koulibaly", "Sergej Milinković-Savić|Milinkovic-Savic|SMS|Milinkovic Savic",
    "Aymeric Laporte|Laporte", "Édouard Mendy|Edouard Mendy", "Marcelo Brozović|Brozovic|Marcelo Brozovic",
    "Allan Saint-Maximin|Saint-Maximin|ASM|Saint Maximin", "Franck Kessié|Kessie|Franck Kessie", "Yannick Carrasco|Carrasco",
    "Seko Fofana|Fofana", "Malcom", "Otávio|Otavio", "Gabri Veiga|Veiga", "Alex Telles|Telles", "Jota|José Ignacio Peleteiro|Jose Ignacio Peleteiro",
    "Georginio Wijnaldum|Wijnaldum|Gini Wijnaldum", "Moussa Dembélé|Moussa Dembele", "Demarai Gray", "Roger Ibañez|Ibanez|Roger Ibanez",
    "Yassine Bounou|Bounou|Bono",
  ]),
];
