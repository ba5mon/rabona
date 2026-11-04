import "server-only";
import { q } from "../types";

export const history = [
  q("hi-zlatan-clubs", "history", 1, "Zlatan Ibrahimović got around. Which club did he play for?", [
    "Manchester United", "AC Milan", "Barcelona", "Paris Saint-Germain", "Juventus", "Inter", "Ajax", "LA Galaxy",
    "Malmö FF|Malmo|Malmö|Malmo FF",
  ]),
  q("hi-anelka-clubs", "history", 3, "Which club did Nicolas Anelka play for?", [
    "Arsenal", "Chelsea", "Real Madrid", "Paris Saint-Germain", "Liverpool", "Manchester City", "Juventus",
    "Bolton Wanderers", "Fenerbahçe", "West Bromwich Albion", "Shanghai Shenhua|Shenhua", "Mumbai City|Mumbai City FC|Mumbai",
  ]),
  q("hi-etoo-clubs", "history", 3, "Samuel Eto'o's career: pick one of his clubs.", [
    "Barcelona", "Inter", "Chelsea", "Real Madrid", "Mallorca|RCD Mallorca", "Everton|Toffees", "Anzhi Makhachkala|Anzhi",
    "Sampdoria", "Espanyol|RCD Espanyol", "Leganés|Leganes|CD Leganes", "Antalyaspor", "Konyaspor", "Qatar SC|Qatar Sports Club",
  ]),
  q("hi-beckham-clubs", "history", 1, "Which club did David Beckham play for?", [
    "Manchester United", "Real Madrid", "LA Galaxy", "AC Milan", "Paris Saint-Germain", "Preston North End",
  ]),
  q("hi-lukaku-clubs", "history", 2, "Which club has Romelu Lukaku played for? (up to 2025)", [
    "Chelsea", "Manchester United", "Inter", "Everton|Toffees", "AS Roma", "Napoli", "Anderlecht", "West Bromwich Albion",
  ]),
  q("hi-ronaldinho-clubs", "history", 2, "Where did Ronaldinho play? Give us one of his clubs.", [
    "Barcelona", "AC Milan", "Paris Saint-Germain", "Flamengo", "Grêmio|Gremio", "Atlético Mineiro|Atletico Mineiro|Galo",
    "Querétaro|Queretaro", "Fluminense",
  ]),
  q("hi-falcao-clubs", "history", 3, "Which club has Radamel Falcao played for? (up to 2025)", [
    "Atlético Madrid", "Porto", "AS Monaco", "Manchester United", "Chelsea", "River Plate", "Galatasaray",
    "Rayo Vallecano|Rayo", "Millonarios",
  ]),
  q("hi-crespo-clubs", "history", 2, "Which club did Hernán Crespo play for?", [
    "Chelsea", "Inter", "AC Milan", "Lazio", "Parma", "River Plate", "Genoa",
  ]),
  q("hi-cavani-clubs", "history", 2, "Edinson Cavani's clubs (up to 2025): give us one.", [
    "Paris Saint-Germain", "Napoli", "Manchester United", "Valencia", "Boca Juniors", "Palermo", "Danubio",
  ]),
  q("hi-henry-clubs", "history", 1, "Which club did Thierry Henry play for?", [
    "Arsenal", "Barcelona", "Juventus", "AS Monaco", "New York Red Bulls",
  ]),
  q("hi-ronaldo-clubs", "history", 1, "Which club has Cristiano Ronaldo played for? (up to 2025)", [
    "Real Madrid", "Manchester United", "Juventus", "Al Nassr", "Sporting CP",
  ]),
  q("hi-r9-clubs", "history", 2, "Which club did the Brazilian Ronaldo (R9) play for?", [
    "Real Madrid", "Barcelona", "Inter", "AC Milan", "PSV Eindhoven", "Corinthians", "Cruzeiro",
  ]),
];
