import thumbnails from './sample-thumbnails.json' with { type: 'json' };

// The web preview and the Worker render the same example.
const commute = {
  en: ['Morning commute', '08:12 train to Central', '4-minute delay', 'Departs from platform 2', '09:00 team meeting', 'Train delayed', 'The 08:12 train to Central will depart 4 minutes late from platform 2.'],
  ja: ['朝の通勤', '08:12 品川方面', '発車が4分遅れ', '2番線から出発', '09:00 チーム定例', '電車が4分遅れ', '08:12の品川方面行きは、2番線から4分遅れで出発します。'],
  'zh-Hans': ['早晨通勤', '08:12 开往中央站', '晚点4分钟', '从2号站台发车', '09:00 团队例会', '列车晚点', '08:12 开往中央站的列车晚点4分钟，将从2号站台发车。'],
  'zh-Hant': ['早晨通勤', '08:12 開往中央站', '誤點4分鐘', '從2號月台出發', '09:00 團隊例會', '列車誤點', '08:12 開往中央站的列車誤點4分鐘，將從2號月台出發。'],
  es: ['Trayecto al trabajo', '08:12 tren a Central', 'Retraso de 4 minutos', 'Salida desde el andén 2', '09:00 reunión de equipo', 'Tren con retraso', 'El tren de las 08:12 a Central saldrá 4 minutos tarde desde el andén 2.'],
  fr: ['Trajet du matin', '08:12 train pour Central', '4 minutes de retard', 'Départ voie 2', '09:00 réunion d’équipe', 'Train retardé', 'Le train de 08:12 pour Central partira de la voie 2 avec 4 minutes de retard.'],
  de: ['Arbeitsweg am Morgen', '08:12 Zug zum Hauptbahnhof', '4 Minuten Verspätung', 'Abfahrt von Gleis 2', '09:00 Teambesprechung', 'Zug verspätet', 'Der Zug um 08:12 zum Hauptbahnhof fährt 4 Minuten später von Gleis 2 ab.'],
  it: ['Tragitto del mattino', '08:12 treno per Centrale', 'Ritardo di 4 minuti', 'Partenza dal binario 2', '09:00 riunione del team', 'Treno in ritardo', 'Il treno delle 08:12 per Centrale partirà dal binario 2 con 4 minuti di ritardo.'],
  ko: ['아침 출근길', '08:12 중앙역행 열차', '4분 지연', '2번 승강장에서 출발', '09:00 팀 회의', '열차 지연', '08:12 중앙역행 열차가 2번 승강장에서 4분 늦게 출발합니다.'],
};

export function commuteSample(locale) {
  if (!Object.hasOwn(commute, locale)) return null;
  const [title, first, second, third, fourth, noticeTitle, description] = commute[locale];
  return {
    widget: { title, items: [first, second, third, fourth] },
    notification: { title: noticeTitle, description },
  };
}

export function displaySample(locale, example) {
  const sample = commuteSample(locale);
  if (!sample) return null;
  switch (example) {
    case 'text':
      return { widget: splitCommute(sample.widget, locale, false) };
    case 'thumbnails':
      return { widget: splitCommute(sample.widget, locale, true) };
    case 'notification':
      return { notification: sample.notification };
    default:
      return null;
  }
}

export function expandedPreviewItems(widget) {
  return widget.expanded.items.map((item, index) => {
    const image = widget.card.items[index]?.image;
    return image ? { text: typeof item === 'string' ? item : item.text, image } : item;
  });
}

const tripDetails = {
  en: ['08:16 estimated departure', '08:38 arrival at Central', 'Exit north for the office'],
  ja: ['08:16 発車見込み', '08:38 品川着', 'オフィスへは北口から'],
  'zh-Hans': ['预计08:16发车', '08:38 到达中央站', '从北出口前往办公室'],
  'zh-Hant': ['預計08:16發車', '08:38 抵達中央站', '從北出口前往辦公室'],
  es: ['Salida prevista a las 08:16', '08:38 llegada a Central', 'Salida norte hacia la oficina'],
  fr: ['Départ prévu à 08:16', '08:38 arrivée à Central', 'Sortie nord vers le bureau'],
  de: ['Abfahrt voraussichtlich 08:16', '08:38 Ankunft am Hauptbahnhof', 'Nordausgang zum Büro'],
  it: ['Partenza prevista alle 08:16', '08:38 arrivo a Centrale', 'Uscita nord per l’ufficio'],
  ko: ['08:16 출발 예정', '08:38 중앙역 도착', '북쪽 출구에서 사무실로'],
};

function splitCommute(widget, locale, withImages) {
  const images = [thumbnails.train, thumbnails.clock, thumbnails.platform, thumbnails.calendar];
  return {
    title: widget.title,
    card: withImages
      ? { layout: 'thumbnails', items: widget.items.map((text, index) => ({ text, image: images[index] })) }
      : { items: widget.items },
    expanded: { items: [...widget.items, ...tripDetails[locale]] },
  };
}
