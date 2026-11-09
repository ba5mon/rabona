import "server-only";
import { q } from "../types";

export const records = [
  q("rc-pl-100-goals", "records", 2, "Name a player who has scored 100 or more Premier League goals.", [
    "Alan Shearer", "Harry Kane", "Wayne Rooney", "Thierry Henry", "Sergio Agüero", "Mohamed Salah", "Frank Lampard",
    "Andy Cole", "Michael Owen", "Robbie Fowler|Fowler|God", "Jermain Defoe|Defoe", "Robin van Persie", "Jamie Vardy",
    "Erling Haaland", "Son Heung-min", "Didier Drogba", "Steven Gerrard", "Les Ferdinand|Sir Les", "Teddy Sheringham",
    "Raheem Sterling|Sterling", "Romelu Lukaku|Lukaku", "Ian Wright|Wrighty", "Dwight Yorke|Yorke", "Jimmy Floyd Hasselbaink",
    "Robbie Keane|Keane", "Nicolas Anelka", "Peter Crouch|Crouch", "Emile Heskey|Heskey", "Ryan Giggs|Giggs",
    "Paul Scholes|Scholes", "Dion Dublin|Dublin", "Darren Bent", "Matt Le Tissier|Le Tissier|Le God",
  ]),
  q("rc-pl-30-season", "records", 2, "Name a player who scored 30 or more goals in a single Premier League season (up to 2024–25).", [
    "Erling Haaland", "Mohamed Salah", "Alan Shearer", "Cristiano Ronaldo", "Luis Suárez", "Thierry Henry", "Harry Kane",
    "Robin van Persie", "Andy Cole", "Kevin Phillips|Super Kev",
  ]),
  q("rc-pl-five-goals", "records", 3, "Name a player who scored five goals in a single Premier League match (up to 2024–25).", [
    "Sergio Agüero", "Alan Shearer", "Andy Cole", "Dimitar Berbatov|Berbatov", "Jermain Defoe|Defoe",
  ]),
  q("rc-three-ucl-clubs", "records", 1, "Name a club that has won the European Cup / Champions League at least three times.", [
    "Real Madrid", "AC Milan", "Bayern Munich", "Liverpool", "Barcelona", "Ajax", "Inter", "Manchester United",
  ]),
  q("rc-pl-two-clubs", "records", 3, "Name a player who won the Premier League title with two different clubs.", [
    "N'Golo Kanté", "Riyad Mahrez", "James Milner|Milner|Milly", "Ashley Cole", "Carlos Tevez|Tevez", "Nicolas Anelka",
    "Kolo Touré", "Gaël Clichy|Clichy|Gael Clichy", "Henning Berg|Berg",
    "Robert Huth|Huth",
  ]),
];
