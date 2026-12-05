/**
 * Schools a learner can pick in onboarding. Korean international and foreign
 * schools first, then Korean arts and international-track schools, then
 * American and international schools around the world, then a few US and UK
 * schools with strong music programmes. Names are the schools' own; names in
 * Korea carry the Korean name too, so either one finds it.
 *
 * A school is only a label until it gives out codes: see SCHOOL_CODES in
 * billing/billing.ts for the ones that do.
 */
export interface School {
  id: string;
  name: string;
  /** The Korean name, for schools in Korea. */
  ko?: string;
  city: string;
  country: string;
}

type Raw = [name: string, ko: string, city: string, country: string];

const KOREA_INTERNATIONAL: Raw[] = [
  ['Chadwick International', '채드윅 송도국제학교', 'Incheon', 'Korea'],
  ['Seoul Foreign School', '서울외국인학교', 'Seoul', 'Korea'],
  ['Seoul International School', '서울국제학교', 'Seongnam', 'Korea'],
  ['Korea International School', '한국국제학교', 'Seongnam', 'Korea'],
  ['Korea International School Jeju', '한국국제학교 제주', 'Jeju', 'Korea'],
  ['Dwight School Seoul', '드와이트스쿨 서울', 'Seoul', 'Korea'],
  ['Yongsan International School of Seoul', '용산국제학교', 'Seoul', 'Korea'],
  ['Dulwich College Seoul', '덜위치칼리지 서울영국학교', 'Seoul', 'Korea'],
  ['Korea Kent Foreign School', '한국켄트외국인학교', 'Seoul', 'Korea'],
  ['Korea Foreign School', '한국외국인학교', 'Seoul', 'Korea'],
  ['Asia Pacific International School', '아시아퍼시픽국제외국인학교', 'Seoul', 'Korea'],
  ['International Christian School', '국제크리스천학교', 'Uijeongbu', 'Korea'],
  ['Deutsche Schule Seoul International', '서울독일학교', 'Seoul', 'Korea'],
  ['Lycée Français de Séoul', '서울프랑스학교', 'Seoul', 'Korea'],
  ['Seoul Japanese School', '서울일본인학교', 'Seoul', 'Korea'],
  ['Seoul Overseas Chinese High School', '한성화교중고등학교', 'Seoul', 'Korea'],
  ['Gyeonggi Suwon International School', '경기수원외국인학교', 'Suwon', 'Korea'],
  ['Cheongna Dalton School', '청라달튼외국인학교', 'Incheon', 'Korea'],
  ['Busan Foreign School', '부산외국인학교', 'Busan', 'Korea'],
  ['International School of Busan', '부산국제외국인학교', 'Busan', 'Korea'],
  ['Daegu International School', '대구국제학교', 'Daegu', 'Korea'],
  ['Taejon Christian International School', '대전외국인학교', 'Daejeon', 'Korea'],
  ['Gwangju Foreign School', '광주외국인학교', 'Gwangju', 'Korea'],
  ['Hyundai Foreign School', '현대외국인학교', 'Ulsan', 'Korea'],
  ['North London Collegiate School Jeju', 'NLCS 제주', 'Jeju', 'Korea'],
  ['Branksome Hall Asia', '브랭섬홀 아시아', 'Jeju', 'Korea'],
  ['St. Johnsbury Academy Jeju', '세인트존스베리 아카데미 제주', 'Jeju', 'Korea'],
  ['Humphreys High School', '험프리스 고등학교', 'Pyeongtaek', 'Korea'],
  ['Osan Middle High School', '오산 미들하이스쿨', 'Pyeongtaek', 'Korea'],
];

const KOREA_SCHOOLS: Raw[] = [
  ['Korean Minjok Leadership Academy', '민족사관고등학교', 'Hoengseong', 'Korea'],
  ['Hankuk Academy of Foreign Studies', '용인한국외국어대학교부설고등학교', 'Yongin', 'Korea'],
  ['Cheongshim International Academy', '청심국제중고등학교', 'Gapyeong', 'Korea'],
  ['Daewon Foreign Language High School', '대원외국어고등학교', 'Seoul', 'Korea'],
  ['Daeil Foreign Language High School', '대일외국어고등학교', 'Seoul', 'Korea'],
  ['Hanyoung Foreign Language High School', '한영외국어고등학교', 'Seoul', 'Korea'],
  ['Myungduk Foreign Language High School', '명덕외국어고등학교', 'Seoul', 'Korea'],
  ['Ewha Girls’ Foreign Language High School', '이화여자외국어고등학교', 'Seoul', 'Korea'],
  ['Seoul Foreign Language High School', '서울외국어고등학교', 'Seoul', 'Korea'],
  ['Gyeonggi Academy of Foreign Languages', '경기외국어고등학교', 'Uiwang', 'Korea'],
  ['Goyang Foreign Language High School', '고양외국어고등학교', 'Goyang', 'Korea'],
  ['Busan Foreign Language High School', '부산외국어고등학교', 'Busan', 'Korea'],
  ['Hana Academy Seoul', '하나고등학교', 'Seoul', 'Korea'],
  ['Seoul International High School', '서울국제고등학교', 'Seoul', 'Korea'],
  ['Korea Science Academy of KAIST', '한국과학영재학교', 'Busan', 'Korea'],
  ['Seoul Science High School', '서울과학고등학교', 'Seoul', 'Korea'],
  ['Gyeonggi Science High School', '경기과학고등학교', 'Suwon', 'Korea'],
  ['Sangsan High School', '상산고등학교', 'Jeonju', 'Korea'],
  ['Whimoon High School', '휘문고등학교', 'Seoul', 'Korea'],
  ['Kyunggi High School', '경기고등학교', 'Seoul', 'Korea'],
  ['Yewon School', '예원학교', 'Seoul', 'Korea'],
  ['Seoul Arts High School', '서울예술고등학교', 'Seoul', 'Korea'],
  ['Sunhwa Arts Middle School', '선화예술중학교', 'Seoul', 'Korea'],
  ['Sunhwa Arts High School', '선화예술고등학교', 'Seoul', 'Korea'],
  ['Dukwon Arts High School', '덕원예술고등학교', 'Seoul', 'Korea'],
  ['Kaywon High School of Arts', '계원예술고등학교', 'Seongnam', 'Korea'],
  ['Goyang Arts High School', '고양예술고등학교', 'Goyang', 'Korea'],
  ['Anyang Arts High School', '안양예술고등학교', 'Anyang', 'Korea'],
  ['Busan Arts High School', '부산예술고등학교', 'Busan', 'Korea'],
  ['Daegu Arts High School', '대구예술고등학교', 'Daegu', 'Korea'],
  ['Korea National University of Arts', '한국예술종합학교', 'Seoul', 'Korea'],
  ['Seoul National University College of Music', '서울대학교 음악대학', 'Seoul', 'Korea'],
  ['Yonsei University College of Music', '연세대학교 음악대학', 'Seoul', 'Korea'],
  ['Ewha Womans University College of Music', '이화여자대학교 음악대학', 'Seoul', 'Korea'],
];

const WORLD: Raw[] = [
  // Japan
  ['The American School in Japan', '', 'Tokyo', 'Japan'],
  ['St. Mary’s International School', '', 'Tokyo', 'Japan'],
  ['Seisen International School', '', 'Tokyo', 'Japan'],
  ['Nishimachi International School', '', 'Tokyo', 'Japan'],
  ['British School in Tokyo', '', 'Tokyo', 'Japan'],
  ['Yokohama International School', '', 'Yokohama', 'Japan'],
  ['Canadian Academy', '', 'Kobe', 'Japan'],
  ['Osaka International School', '', 'Osaka', 'Japan'],
  // China, Hong Kong, Taiwan
  ['Shanghai American School', '', 'Shanghai', 'China'],
  ['Concordia International School Shanghai', '', 'Shanghai', 'China'],
  ['Dulwich College Shanghai Pudong', '', 'Shanghai', 'China'],
  ['Western International School of Shanghai', '', 'Shanghai', 'China'],
  ['International School of Beijing', '', 'Beijing', 'China'],
  ['Western Academy of Beijing', '', 'Beijing', 'China'],
  ['Dulwich College Beijing', '', 'Beijing', 'China'],
  ['Beijing City International School', '', 'Beijing', 'China'],
  ['Shekou International School', '', 'Shenzhen', 'China'],
  ['American International School of Guangzhou', '', 'Guangzhou', 'China'],
  ['Hong Kong International School', '', 'Hong Kong', 'Hong Kong'],
  ['Chinese International School', '', 'Hong Kong', 'Hong Kong'],
  ['Canadian International School of Hong Kong', '', 'Hong Kong', 'Hong Kong'],
  ['German Swiss International School', '', 'Hong Kong', 'Hong Kong'],
  ['Hong Kong Academy', '', 'Hong Kong', 'Hong Kong'],
  ['Korean International School Hong Kong', '홍콩한국국제학교', 'Hong Kong', 'Hong Kong'],
  ['Taipei American School', '', 'Taipei', 'Taiwan'],
  ['Morrison Academy', '', 'Taichung', 'Taiwan'],
  ['Kaohsiung American School', '', 'Kaohsiung', 'Taiwan'],
  // Southeast Asia
  ['Singapore American School', '', 'Singapore', 'Singapore'],
  ['United World College of South East Asia', '', 'Singapore', 'Singapore'],
  ['Tanglin Trust School', '', 'Singapore', 'Singapore'],
  ['Stamford American International School', '', 'Singapore', 'Singapore'],
  ['Dulwich College Singapore', '', 'Singapore', 'Singapore'],
  ['Canadian International School Singapore', '', 'Singapore', 'Singapore'],
  ['International School Bangkok', '', 'Bangkok', 'Thailand'],
  ['NIST International School', '', 'Bangkok', 'Thailand'],
  ['Ruamrudee International School', '', 'Bangkok', 'Thailand'],
  ['Bangkok Patana School', '', 'Bangkok', 'Thailand'],
  ['International School Manila', '', 'Manila', 'Philippines'],
  ['Brent International School Manila', '', 'Manila', 'Philippines'],
  ['Jakarta Intercultural School', '', 'Jakarta', 'Indonesia'],
  ['Bali Island School', '', 'Bali', 'Indonesia'],
  ['International School of Kuala Lumpur', '', 'Kuala Lumpur', 'Malaysia'],
  ['Mont’Kiara International School', '', 'Kuala Lumpur', 'Malaysia'],
  ['United Nations International School of Hanoi', '', 'Hanoi', 'Vietnam'],
  ['Saigon South International School', '', 'Ho Chi Minh City', 'Vietnam'],
  ['International School Ho Chi Minh City', '', 'Ho Chi Minh City', 'Vietnam'],
  ['Korean International School in Ho Chi Minh City', '호치민시한국국제학교', 'Ho Chi Minh City', 'Vietnam'],
  ['Hanoi Korean International School', '하노이한국국제학교', 'Hanoi', 'Vietnam'],
  // South Asia, Middle East
  ['American Embassy School', '', 'New Delhi', 'India'],
  ['American School of Bombay', '', 'Mumbai', 'India'],
  ['Kodaikanal International School', '', 'Kodaikanal', 'India'],
  ['Woodstock School', '', 'Mussoorie', 'India'],
  ['American School of Dubai', '', 'Dubai', 'UAE'],
  ['Dubai American Academy', '', 'Dubai', 'UAE'],
  ['American Community School of Abu Dhabi', '', 'Abu Dhabi', 'UAE'],
  ['American School of Doha', '', 'Doha', 'Qatar'],
  ['American Community School Beirut', '', 'Beirut', 'Lebanon'],
  ['Robert College', '', 'Istanbul', 'Türkiye'],
  // Europe
  ['The American School in London', '', 'London', 'UK'],
  ['American School of Paris', '', 'Paris', 'France'],
  ['International School of Brussels', '', 'Brussels', 'Belgium'],
  ['American School of The Hague', '', 'The Hague', 'Netherlands'],
  ['International School of Amsterdam', '', 'Amsterdam', 'Netherlands'],
  ['Frankfurt International School', '', 'Frankfurt', 'Germany'],
  ['Munich International School', '', 'Munich', 'Germany'],
  ['Berlin Brandenburg International School', '', 'Berlin', 'Germany'],
  ['American International School Vienna', '', 'Vienna', 'Austria'],
  ['Vienna International School', '', 'Vienna', 'Austria'],
  ['Zurich International School', '', 'Zurich', 'Switzerland'],
  ['International School of Geneva', '', 'Geneva', 'Switzerland'],
  ['Leysin American School', '', 'Leysin', 'Switzerland'],
  ['TASIS The American School in Switzerland', '', 'Lugano', 'Switzerland'],
  ['Aiglon College', '', 'Villars', 'Switzerland'],
  ['Le Rosey', '', 'Rolle', 'Switzerland'],
  ['American Overseas School of Rome', '', 'Rome', 'Italy'],
  ['American School of Milan', '', 'Milan', 'Italy'],
  ['American School of Madrid', '', 'Madrid', 'Spain'],
  ['American School of Barcelona', '', 'Barcelona', 'Spain'],
  ['Copenhagen International School', '', 'Copenhagen', 'Denmark'],
  ['Stockholm International School', '', 'Stockholm', 'Sweden'],
  ['American School of Warsaw', '', 'Warsaw', 'Poland'],
  ['International School of Prague', '', 'Prague', 'Czechia'],
  ['American International School of Budapest', '', 'Budapest', 'Hungary'],
  ['Eton College', '', 'Windsor', 'UK'],
  ['Harrow School', '', 'London', 'UK'],
  ['Wycombe Abbey', '', 'High Wycombe', 'UK'],
  ['The Purcell School', '', 'Bushey', 'UK'],
  ['Chetham’s School of Music', '', 'Manchester', 'UK'],
  ['Yehudi Menuhin School', '', 'Cobham', 'UK'],
  ['Wells Cathedral School', '', 'Wells', 'UK'],
  // Americas
  ['Graded – The American School of São Paulo', '', 'São Paulo', 'Brazil'],
  ['The American School Foundation', '', 'Mexico City', 'Mexico'],
  ['Colegio Nueva Granada', '', 'Bogotá', 'Colombia'],
  ['Lincoln School', '', 'San José', 'Costa Rica'],
  ['Upper Canada College', '', 'Toronto', 'Canada'],
  ['Branksome Hall', '', 'Toronto', 'Canada'],
  ['St. George’s School', '', 'Vancouver', 'Canada'],
  // United States
  ['Interlochen Arts Academy', '', 'Interlochen, MI', 'USA'],
  ['Idyllwild Arts Academy', '', 'Idyllwild, CA', 'USA'],
  ['Walnut Hill School for the Arts', '', 'Natick, MA', 'USA'],
  ['Fiorello H. LaGuardia High School of Music & Art', '', 'New York, NY', 'USA'],
  ['Juilliard Pre-College', '', 'New York, NY', 'USA'],
  ['Manhattan School of Music Precollege', '', 'New York, NY', 'USA'],
  ['Phillips Academy Andover', '', 'Andover, MA', 'USA'],
  ['Phillips Exeter Academy', '', 'Exeter, NH', 'USA'],
  ['Choate Rosemary Hall', '', 'Wallingford, CT', 'USA'],
  ['Deerfield Academy', '', 'Deerfield, MA', 'USA'],
  ['The Hotchkiss School', '', 'Lakeville, CT', 'USA'],
  ['The Lawrenceville School', '', 'Lawrenceville, NJ', 'USA'],
  ['Groton School', '', 'Groton, MA', 'USA'],
  ['St. Paul’s School', '', 'Concord, NH', 'USA'],
  ['The Taft School', '', 'Watertown, CT', 'USA'],
  ['Milton Academy', '', 'Milton, MA', 'USA'],
  ['Loomis Chaffee', '', 'Windsor, CT', 'USA'],
  ['Peddie School', '', 'Hightstown, NJ', 'USA'],
  ['The Hill School', '', 'Pottstown, PA', 'USA'],
  ['Cate School', '', 'Carpinteria, CA', 'USA'],
  ['The Thacher School', '', 'Ojai, CA', 'USA'],
  ['Stuyvesant High School', '', 'New York, NY', 'USA'],
  ['Bronx High School of Science', '', 'New York, NY', 'USA'],
  ['Horace Mann School', '', 'New York, NY', 'USA'],
  ['Trinity School', '', 'New York, NY', 'USA'],
  ['The Dalton School', '', 'New York, NY', 'USA'],
  ['Thomas Jefferson High School for Science and Technology', '', 'Alexandria, VA', 'USA'],
  ['Sidwell Friends School', '', 'Washington, DC', 'USA'],
  ['Harvard-Westlake School', '', 'Los Angeles, CA', 'USA'],
  ['Lakeside School', '', 'Seattle, WA', 'USA'],
  ['Punahou School', '', 'Honolulu, HI', 'USA'],
  ['Lowell High School', '', 'San Francisco, CA', 'USA'],
  ['Troy High School', '', 'Fullerton, CA', 'USA'],
  ['Mission San Jose High School', '', 'Fremont, CA', 'USA'],
  ['Lynbrook High School', '', 'San Jose, CA', 'USA'],
  ['Monta Vista High School', '', 'Cupertino, CA', 'USA'],
  ['Palo Alto High School', '', 'Palo Alto, CA', 'USA'],
  ['Henry M. Gunn High School', '', 'Palo Alto, CA', 'USA'],
  ['Northside College Preparatory High School', '', 'Chicago, IL', 'USA'],
  ['New Trier High School', '', 'Winnetka, IL', 'USA'],
  ['Stevenson High School', '', 'Lincolnshire, IL', 'USA'],
  ['Plano Senior High School', '', 'Plano, TX', 'USA'],
  ['Westlake High School', '', 'Austin, TX', 'USA'],
  ['Fort Lee High School', '', 'Fort Lee, NJ', 'USA'],
  ['Bergen County Academies', '', 'Hackensack, NJ', 'USA'],
  ['Cresskill High School', '', 'Cresskill, NJ', 'USA'],
  ['Tenafly High School', '', 'Tenafly, NJ', 'USA'],
  ['Great Neck South High School', '', 'Great Neck, NY', 'USA'],
  ['Jericho High School', '', 'Jericho, NY', 'USA'],
  ['Lexington High School', '', 'Lexington, MA', 'USA'],
  ['Newton North High School', '', 'Newton, MA', 'USA'],
  ['Wayzata High School', '', 'Plymouth, MN', 'USA'],
  ['Walt Whitman High School', '', 'Bethesda, MD', 'USA'],
  ['Montgomery Blair High School', '', 'Silver Spring, MD', 'USA'],
  ['Langley High School', '', 'McLean, VA', 'USA'],
  ['Northwood High School', '', 'Irvine, CA', 'USA'],
  ['University High School', '', 'Irvine, CA', 'USA'],
  ['Diamond Bar High School', '', 'Diamond Bar, CA', 'USA'],
  ['Arcadia High School', '', 'Arcadia, CA', 'USA'],
  // Australia, New Zealand
  ['Sydney Grammar School', '', 'Sydney', 'Australia'],
  ['Melbourne Grammar School', '', 'Melbourne', 'Australia'],
  ['Geelong Grammar School', '', 'Geelong', 'Australia'],
  ['Australian International School', '', 'Singapore', 'Singapore'],
  ['King’s College', '', 'Auckland', 'New Zealand'],
];

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const SCHOOLS: School[] = [...KOREA_INTERNATIONAL, ...KOREA_SCHOOLS, ...WORLD].map(([name, ko, city, country]) => ({
  id: slug(`${name}-${city}`),
  name,
  ...(ko ? { ko } : {}),
  city,
  country,
}));

/** Shown before anything is typed. */
export const SUGGESTED = SCHOOLS.slice(0, 8);

/** Lower case, accents and punctuation off, so "St Marys" finds "St. Mary’s". */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

const HAY = SCHOOLS.map((s) => ({ s, name: fold(s.name), ko: fold(s.ko ?? ''), place: fold(`${s.city}${s.country}`) }));

/** Schools matching every word typed, best first: name starts, then name contains, then place. */
export function searchSchools(query: string, limit = 30): School[] {
  const words = query.split(/\s+/).map(fold).filter(Boolean);
  if (!words.length) return SUGGESTED;
  const scored: { s: School; score: number }[] = [];
  for (const h of HAY) {
    const all = h.name + h.ko + h.place;
    if (!words.every((w) => all.includes(w))) continue;
    const first = words[0];
    const score = h.name.startsWith(first) || h.ko.startsWith(first) ? 0 : h.name.includes(first) || h.ko.includes(first) ? 1 : 2;
    scored.push({ s: h.s, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.s.name.localeCompare(b.s.name))
    .slice(0, limit)
    .map((x) => x.s);
}
