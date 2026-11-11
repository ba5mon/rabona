// Run: npm run check:lang — answers typed in the players' languages: every country in Spanish, French, Portuguese
// and Arabic, Arabic player and club names, and answers that must stay wrong (a first name alone, another country).
import "./shim-next";

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log(`✗ ${msg}`); failures++; } };

async function main() {
  const { compile, resolveAnswer } = await import("../src/server/kb/matcher");
  const mk = (id: string, answers: string[]) => compile({ id, category: "players" as never, difficulty: "medium" as never, text: "x", answers });
  const say = (q: ReturnType<typeof mk>, input: string) => {
    const r = resolveAnswer(q, input);
    return r?.kind === "match" ? r.match.display : r?.kind === "choose" ? "choose:" + r.options.map((o) => o.display).join("/") : "—";
  };

  // every country, in every language, by the runtime's own names
  const codes: Record<string, string> = { Germany: "DE", France: "FR", Brazil: "BR", Spain: "ES", Argentina: "AR", Netherlands: "NL", Morocco: "MA", "Saudi Arabia": "SA", Japan: "JP", "South Korea": "KR", "North Korea": "KP", China: "CN", Iraq: "IQ", "United Arab Emirates": "AE", Kuwait: "KW", Iran: "IR", Australia: "AU", Qatar: "QA", "United States": "US", "Ivory Coast": "CI", "Czech Republic": "CZ", "Republic of Ireland": "IE", Belgium: "BE", Croatia: "HR", Switzerland: "CH", Egypt: "EG", Algeria: "DZ", Tunisia: "TN", Senegal: "SN", Cameroon: "CM", Nigeria: "NG", Mexico: "MX", Uruguay: "UY", Colombia: "CO", Chile: "CL", Turkey: "TR", Greece: "GR", Sweden: "SE", Denmark: "DK", Poland: "PL", Russia: "RU", Italy: "IT", Portugal: "PT", "DR Congo": "CD", "Bosnia and Herzegovina": "BA" };
  const nations = mk("chk-nations", [...Object.keys(codes), "England", "Scotland", "Wales", "Northern Ireland", "Soviet Union", "Yugoslavia", "West Germany"]);
  let n = 0;
  for (const lang of ["es", "fr", "pt", "ar"]) {
    const dn = new Intl.DisplayNames([lang], { type: "region" });
    for (const [en, c] of Object.entries(codes)) { const t = dn.of(c)!; n++; check(say(nations, t) === en, `${lang} "${t}" should be ${en}, got ${say(nations, t)}`); }
  }
  const named: [string, string][] = [["Inglaterra", "England"], ["Angleterre", "England"], ["إنجلترا", "England"], ["Escocia", "Scotland"], ["Écosse", "Scotland"], ["Gales", "Wales"], ["Irlanda del Norte", "Northern Ireland"], ["URSS", "Soviet Union"], ["Yougoslavie", "Yugoslavia"], ["EEUU", "United States"], ["أمريكا", "United States"], ["Holanda", "Netherlands"], ["Alemania", "Germany"], ["السويد", "Sweden"], ["السعودية", "Saudi Arabia"], ["إيران", "Iran"], ["الإمارات", "United Arab Emirates"], ["الامارات", "United Arab Emirates"], ["امارات", "United Arab Emirates"], ["الامارات العربية المتحدة", "United Arab Emirates"], ["الامارات العربيه المتحده", "United Arab Emirates"], ["الصين", "China"]];
  for (const [t, en] of named) { n++; check(say(nations, t) === en, `"${t}" should be ${en}, got ${say(nations, t)}`); }

  // Arabic players and clubs, and what must stay wrong
  const players = mk("chk-players", ["Mohamed Salah", "Cristiano Ronaldo", "Ronaldo Nazário", "Lionel Messi", "Xavi Hernández", "Iker Casillas", "Thibaut Courtois", "David Villa", "Mesut Özil", "Robert Lewandowski", "Zlatan Ibrahimović", "Luka Modrić", "Kylian Mbappé", "Hatem Ben Arfa", "Gareth Bale"]);
  const clubs = mk("chk-clubs", ["Real Madrid", "FC Barcelona", "Bayern Munich", "Inter Milan", "AC Milan", "Sevilla", "Villarreal", "Lazio", "Al-Hilal", "Al Ahly", "Al-Nassr", "Wydad Casablanca", "Espérance de Tunis", "Olympique de Marseille", "Napoli"]);
  const cases: [ReturnType<typeof mk>, string, string][] = [
    [players, "ميسي", "Lionel Messi"], [players, "محمد صلاح", "Mohamed Salah"], [players, "صلاح", "Mohamed Salah"], [players, "تشافي", "Xavi Hernández"],
    [players, "كاسياس", "Iker Casillas"], [players, "إيكر كاسياس", "Iker Casillas"], [players, "كورتوا", "Thibaut Courtois"], [players, "فيا", "David Villa"],
    [players, "مسعود أوزيل", "Mesut Özil"], [players, "ليفاندوفسكي", "Robert Lewandowski"], [players, "إبراهيموفيتش", "Zlatan Ibrahimović"], [players, "مودريتش", "Luka Modrić"],
    [players, "مبابي", "Kylian Mbappé"], [players, "بن عرفة", "Hatem Ben Arfa"], [players, "بيل", "Gareth Bale"],
    [players, "محمد", "—"], [players, "ديفيد", "—"], [players, "Lionel", "—"], [players, "كريم", "—"],
    [clubs, "ريال مدريد", "Real Madrid"], [clubs, "برشلونة", "FC Barcelona"], [clubs, "البارسا", "FC Barcelona"], [clubs, "Bayern Múnich", "Bayern Munich"],
    [clubs, "إنتر", "Inter Milan"], [clubs, "Inter de Milán", "Inter Milan"], [clubs, "ميلان", "AC Milan"], [clubs, "إشبيلية", "Sevilla"], [clubs, "Séville", "Sevilla"],
    [clubs, "فياريال", "Villarreal"], [clubs, "لاتسيو", "Lazio"], [clubs, "الهلال", "Al-Hilal"], [clubs, "الأهلي", "Al Ahly"], [clubs, "النصر", "Al-Nassr"],
    [clubs, "الوداد", "Wydad Casablanca"], [clubs, "الترجي", "Espérance de Tunis"], [clubs, "Marsella", "Olympique de Marseille"], [clubs, "Nápoles", "Napoli"],
    [nations, "Francia", "France"], [nations, "Brasil", "Brazil"], [nations, "Argentine", "Argentina"], [nations, "Corée du Sud", "South Korea"],
  ];
  for (const [q, t, want] of cases) { n++; check(say(q, t) === want, `"${t}" should be ${want}, got ${say(q, t)}`); }
  console.log(failures ? `\n${failures} of ${n} failed` : `All ${n} language checks passed`);
}
main().then(() => process.exit(failures ? 1 : 0), (e) => { console.error(e); process.exit(1); });
