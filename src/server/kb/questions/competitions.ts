import "server-only";
import { q } from "../types";

export const competitions = [
  q("co-pl-2526", "competitions", 1, "Name a club that played in the 2025–26 Premier League.", [
    "Manchester United", "Liverpool", "Arsenal", "Manchester City", "Chelsea", "Tottenham Hotspur", "Newcastle United",
    "Aston Villa", "West Ham United", "Everton|Toffees", "Brighton & Hove Albion", "Crystal Palace", "Nottingham Forest",
    "Wolverhampton Wanderers", "Fulham|Cottagers", "Brentford|Bees", "AFC Bournemouth|Bournemouth|Cherries",
    "Leeds United", "Burnley|Clarets", "Sunderland|Black Cats|SAFC",
  ]),
  q("co-bundesliga-2425", "competitions", 2, "Name a club that played in the 2024–25 Bundesliga.", [
    "Bayern Munich", "Borussia Dortmund", "Bayer Leverkusen", "RB Leipzig|Leipzig|Red Bull Leipzig", "Eintracht Frankfurt",
    "VfB Stuttgart", "Werder Bremen", "VfL Wolfsburg", "Borussia Mönchengladbach", "SC Freiburg|Freiburg",
    "Union Berlin|1. FC Union Berlin|Union", "1899 Hoffenheim|Hoffenheim|TSG Hoffenheim", "Mainz 05|Mainz|1. FSV Mainz 05",
    "FC Augsburg|Augsburg", "VfL Bochum|Bochum", "FC St. Pauli|St Pauli|St. Pauli", "Holstein Kiel|Kiel",
    "1. FC Heidenheim|Heidenheim",
  ]),
  q("co-laliga-2425", "competitions", 2, "Name a club that played in the 2024–25 La Liga season.", [
    "Real Madrid", "Barcelona", "Atlético Madrid", "Athletic Bilbao", "Villarreal", "Real Betis", "Real Sociedad",
    "Sevilla", "Valencia", "Girona", "Celta Vigo|Celta|RC Celta", "Osasuna|CA Osasuna", "Rayo Vallecano|Rayo",
    "Mallorca|RCD Mallorca", "Getafe", "Espanyol|RCD Espanyol", "Alavés|Alaves|Deportivo Alaves", "Las Palmas|UD Las Palmas",
    "Leganés|Leganes|CD Leganes", "Real Valladolid|Valladolid",
  ]),
  q("co-seriea-2425", "competitions", 2, "Name a club that played in the 2024–25 Serie A season.", [
    "Inter", "AC Milan", "Juventus", "Napoli", "AS Roma", "Lazio", "Atalanta", "Fiorentina", "Bologna", "Torino",
    "Como|Como 1907", "Genoa", "Udinese", "Cagliari", "Lecce|US Lecce", "Parma", "Hellas Verona", "Empoli",
    "Venezia", "Monza|AC Monza",
  ]),
  q("co-conference-league", "competitions", 3, "Name a club that won the UEFA Conference League (2022–2025).", [
    "Chelsea", "AS Roma", "West Ham United", "Olympiacos|Olympiakos|Olympiacos Piraeus",
  ]),
  q("co-euro-finalists", "competitions", 2, "Name a country that has played in a men's European Championship final (1960–2024).", [
    "Spain", "Germany", "Italy", "France", "England", "Portugal", "Netherlands", "Greece", "Denmark", "Soviet Union",
    "Czechoslovakia", "Czech Republic|Czechia", "Yugoslavia", "Belgium",
  ]),
  q("co-ucl-finalists-2020s", "competitions", 1, "Name a club that played in a Champions League final between 2020 and 2025.", [
    "Real Madrid", "Manchester City", "Paris Saint-Germain", "Inter", "Liverpool", "Chelsea", "Bayern Munich", "Borussia Dortmund",
  ]),
];
