import "server-only";
import { q } from "../types";

export const history = [
  q("hi-zlatan-clubs", "history", 1, "Name a club Zlatan Ibrahimović played for.", [
    "Manchester United", "AC Milan", "Barcelona", "Paris Saint-Germain", "Juventus", "Inter", "Ajax", "LA Galaxy",
    "Malmö FF|Malmo|Malmö|Malmo FF",
  ]),
  q("hi-anelka-clubs", "history", 3, "Name a club Nicolas Anelka played for.", [
    "Arsenal", "Chelsea", "Real Madrid", "Paris Saint-Germain", "Liverpool", "Manchester City", "Juventus",
    "Bolton Wanderers", "Fenerbahçe", "West Bromwich Albion", "Shanghai Shenhua|Shenhua", "Mumbai City|Mumbai City FC|Mumbai",
  ]),
  q("hi-etoo-clubs", "history", 3, "Name a club Samuel Eto'o played for.", [
    "Barcelona", "Inter", "Chelsea", "Real Madrid", "Mallorca|RCD Mallorca", "Everton|Toffees", "Anzhi Makhachkala|Anzhi",
    "Sampdoria", "Espanyol|RCD Espanyol", "Leganés|Leganes|CD Leganes", "Antalyaspor", "Konyaspor", "Qatar SC|Qatar Sports Club",
  ]),
  q("hi-beckham-clubs", "history", 1, "Name a club David Beckham played for.", [
    "Manchester United", "Real Madrid", "LA Galaxy", "AC Milan", "Paris Saint-Germain", "Preston North End",
  ]),
  q("hi-lukaku-clubs", "history", 2, "Name a club Romelu Lukaku has played for (up to 2025).", [
    "Chelsea", "Manchester United", "Inter|Inter de Milan|Internazionale|Inter Mediolan", "Everton|Toffees", "AS Roma", "Napoli", "Anderlecht",
    "West Bromwich Albion|West Bromwich|West Brom Albion",
  ]),
  q("hi-ronaldinho-clubs", "history", 2, "Name a club Ronaldinho played for.", [
    "Barcelona", "AC Milan", "Paris Saint-Germain", "Flamengo", "Grêmio|Gremio", "Atlético Mineiro|Atletico Mineiro|Galo",
    "Querétaro|Queretaro", "Fluminense",
  ]),
  q("hi-falcao-clubs", "history", 3, "Name a club Radamel Falcao has played for (up to 2025).", [
    "Atlético Madrid", "Porto", "AS Monaco", "Manchester United", "Chelsea", "River Plate", "Galatasaray",
    "Rayo Vallecano|Rayo", "Millonarios",
    "Lanceros Boyacá|Lanceros Boyaca|Lanceros",
  ]),
  q("hi-crespo-clubs", "history", 2, "Name a club Hernán Crespo played for.", [
    "Chelsea", "Inter", "AC Milan", "Lazio", "Parma", "River Plate", "Genoa",
  ]),
  q("hi-cavani-clubs", "history", 2, "Name a club Edinson Cavani has played for (up to 2025).", [
    "Paris Saint-Germain", "Napoli", "Manchester United", "Valencia", "Boca Juniors", "Palermo", "Danubio",
  ]),
  q("hi-henry-clubs", "history", 1, "Name a club Thierry Henry played for.", [
    "Arsenal", "Barcelona", "Juventus", "AS Monaco", "New York Red Bulls",
  ]),
  q("hi-ronaldo-clubs", "history", 1, "Name a club Cristiano Ronaldo has played for (up to 2025).", [
    "Real Madrid", "Manchester United", "Juventus", "Al Nassr", "Sporting CP",
  ]),
  q("hi-r9-clubs", "history", 2, "Name a club the Brazilian Ronaldo (R9) played for.", [
    "Real Madrid", "Barcelona", "Inter", "AC Milan", "PSV Eindhoven", "Corinthians", "Cruzeiro",
  ]),
];
