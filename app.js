'use strict';
// Публичный сайт клуба Ural Hearts. Данные — /api/catalog и /api/merch, правятся в админке (/admin).
const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const money = n => n == null ? 'Стоимость ещё не объявлена' : new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
const uhT = (key, vars) => (typeof window.uhT === 'function' ? window.uhT(key, vars) : key);
/** Строка цены для гостя: своя подпись из админки, иначе сумма, иначе «Стоимость сообщим лично». */
function tripPricePublicLine(t) {
  if (!t) return '';
  if (t.priceFromLabel) return String(t.priceFromLabel);
  if (t.price != null) return money(t.price);
  return uhT('priceHidden');
}
function phoneDigitsOk(raw) {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '7') return true;
  if (d.length === 11 && d[0] === '8') return true;
  return d.length === 10;
}
const $ = q => document.querySelector(q);
const main = $('#main'), dlg = $('#dialog');
const photoRev = '20261224a';
const siteRoot = p => {
  if (!p) return '';
  if (/^https?:\/\//i.test(p) || p.startsWith('//') || p.startsWith('/')) return p;
  return '/' + p.replace(/^\//, '');
};
const INQUIRY_TRIPS = new Set(['wild-kitchen', 'venue-rental', 'corp-forums', 'corp-ural-events', 'business-dinners', 'retreats']);
/** Обложки: где держать главное в широком кадре. Ключ — сам снимок: загрузят в админке другую обложку, и сдвиг не помешает. */
const COVER_CROP = {
  'photos/venue-rental-fire.jpg': 'center 64%',
  'photos/altai-cover.jpg': 'center 66%',
  'photos/ridder-02.jpg': 'center 14%', 'photos/ridder-school-cover.jpg': 'center 54%',
  'photos/business-dinners-cover.jpg': 'center 72%',
  'photos/wild-kitchen-cover.jpg': 'center 85%',
  'photos/retreats-cover.jpg': 'center 85%'
};
const coverCropStyle = src => (COVER_CROP[src] ? ` style="object-position:${COVER_CROP[src]}"` : '');
/** Все действия «к Кате» ведут в её Telegram (ТЗ 03.12, п. 5) */
const KATYA_TG = 'https://t.me/ekaterina_sukhova_Ural_hearts';
const KATYA_MAX = 'https://max.ru/+79101332018';
const katyaContactBtn = (cls = 'btn') => `<a class="${cls}" href="${KATYA_TG}" target="_blank" rel="noopener noreferrer">Связаться с Катей</a>`;
/** Заявка Кате: окно с готовым текстом и двумя кнопками (ТЗ п. 2, 3, 5). Без базы и CRM.
 *  Telegram подставляет текст в чат сам (t.me/<user>?text=), для MAX текст копируется в буфер. */
function katyaSendModal(title, text, lead = '') {
  const tg = `${KATYA_TG}?text=${encodeURIComponent(text)}`;
  modal(`<h2>${safe(title)}</h2>${lead ? `<p class="notes">${safe(lead)}</p>` : ''}
    <pre class="katya-msg" data-katya-text>${safe(text)}</pre>
    <div class="actions katya-send">
      <a class="btn" href="${safe(tg)}" target="_blank" rel="noopener noreferrer" data-katya-copy>Отправить в Telegram</a>
      <a class="btn alt" href="${KATYA_MAX}" target="_blank" rel="noopener noreferrer" data-katya-copy>Отправить в MAX</a>
    </div>
    <p class="notes katya-copied" data-katya-copied hidden>Текст заявки скопирован. Если он не подставился в чат, вставьте его сообщением.</p>`);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-katya-copy]'); if (!a) return;
  const text = document.querySelector('[data-katya-text]')?.textContent || '';
  navigator.clipboard?.writeText(text).catch(() => {});
  const n = document.querySelector('[data-katya-copied]'); if (n) n.hidden = false;
});
window.uhKatyaSend = katyaSendModal;
const MERCH_CART_KEY = 'ural-merch-cart';
let merchCart = [];
const sitePhoto = /^photos\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(jpg|jpeg|png|webp)$/i;
const imgSrc = v => {
  if (!v) return '';
  if (/^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(v)) return siteRoot(v);
  if (sitePhoto.test(v)) return siteRoot(v) + '?v=' + photoRev;
  return '';
};
// Карточки и галереи берут копию 800 px (scripts/make-thumbs.mjs), оригинал — только если экрану нужно больше.
const CARD_SIZES = '(max-width: 700px) 92vw, 360px';
const thumbOf = src => {
  const m = /^\/photos\/((?:[a-z0-9-]+\/)*[a-z0-9-]+)\.(?:jpe?g|png|webp)(\?[^"]*)?$/i.exec(src);
  return m ? `/photos/_thumbs/${m[1]}.jpg${m[2] || ''}` : '';
};
const srcAttrs = src => {
  const thumb = thumbOf(src);
  return thumb ? `src="${thumb}" srcset="${thumb} 800w, ${src} 1600w" sizes="${CARD_SIZES}" data-full="${src}"` : `src="${src}"`;
};
// Фото галерей открываются на весь экран: нажатие, Enter или пробел.
const LIGHTBOX_ATTRS = 'tabindex="0" role="button" aria-haspopup="dialog" data-lightbox-photo';
let catalog = [], merchItems = [];
let filter = 'Все', tab = 'trips', openId = null, toastTimer;
const productById = id => catalog.find(t => t.id === id);
function toast(m) { $('#toast').textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3600); }
function modal(content) { $('#modal').innerHTML = '<button class="close" type="button" data-act="close" aria-label="Закрыть">×</button>' + content; if (!dlg.open) dlg.showModal(); }
function heading(k, t) { return `<div class="heading"><div class="eyebrow">${k}</div><h1>${t}</h1></div>`; }
function shut() { if (dlg.open) dlg.close(); }
const HOME_TABS = new Set(['trips', 'events', 'jetski', 'about', 'merch', 'partners', 'reviews']);
const HOME_CATALOG_SECTIONS = new Set(['events', 'jetski']);
let homeNavObserver = null;
let navSpyLockUntil = 0;
function scrollHomeSection(name, smooth = true) {
  const el = document.getElementById('home-' + name);
  if (el) el.scrollIntoView({behavior:smooth ? 'smooth' : 'auto', block:'start'});
  else window.scrollTo({top:0, behavior:smooth ? 'smooth' : 'auto'});
}
function wireHomeNavSpy() {
  if (homeNavObserver) homeNavObserver.disconnect();
  if (openId) return;
  // вверху страницы подсвечиваем «Поездки», если только сейчас не прокручиваем к выбранному разделу
  if (window.scrollY < 80 && tab !== 'trips' && !homeScrollAfterRender) {
    tab = 'trips';
    document.querySelectorAll('nav [data-tab]').forEach(b => {
      const on = b.dataset.tab === 'trips';
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }
  const sections = [...HOME_TABS].map(t => document.getElementById('home-' + t)).filter(Boolean);
  if (!sections.length) return;
  homeNavObserver = new IntersectionObserver(entries => {
    if (Date.now() < navSpyLockUntil) return;
    const hit = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!hit || openId) return;
    const next = hit.target.id.replace(/^home-/, '');
    if (!HOME_TABS.has(next) || next === tab) return;
    tab = next;
    document.querySelectorAll('nav [data-tab]').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }, {rootMargin:'-8% 0px -72% 0px', threshold:[0.12, 0.35, 0.6]});
  sections.forEach(s => homeNavObserver.observe(s));
}
let homeScrollAfterRender = null;
let homeScrollInstant = false;
function go(v) {
  tab = v; openId = null; shut();
  if (HOME_TABS.has(v)) {
    homeScrollAfterRender = v;
    render();
    spaPush();
    return;
  }
  homeScrollAfterRender = null;
  render();
  spaPush();
  window.scrollTo(0, 0);
}
function ordered() { return [...catalog].sort((a, b) => (b.featured - a.featured)); }
function art(t, lazy = true) {
  const src = imgSrc(t.image);
  const lazyAttr = lazy ? ' loading="lazy" decoding="async"' : ' decoding="async" fetchpriority="high"';
  return src ? `<img class="photo" ${srcAttrs(src)} alt="${safe(t.name)}"${lazyAttr}${coverCropStyle(t.image)}>` : `<div class="art-fallback">Фото места добавим</div>`;
}
const tripCategories = ['Снегоходные туры', 'Гидроциклы', 'Квадротуры', 'Бизнес-мероприятия', 'Активные бизнес-мероприятия', 'Экспедиционные туры', 'Трофейные рыбалки'];
const GENERAL_EVENTS_GROUP = 'Общие мероприятия';
const PUBLIC_EVENT_TITLES = ['завтрак','обед','ужин','бизнес-ужин','тусовка','караоке','баня','трансфер','брифинг','инструктаж','выдача экипировки','сдача экипировки','разгрузка техники','погрузка техники','сон','время на общение'];
function isGeneralEventActivity(act) {
  if ((act?.group || '').trim() === GENERAL_EVENTS_GROUP || act?.kind === 'event') return true;
  const t = String(act?.title || '').trim().toLowerCase();
  return PUBLIC_EVENT_TITLES.some(p => t === p || t.startsWith(p + ' '));
}
function sportActivities(trip) {
  return (trip?.activities || []).filter(a => !isGeneralEventActivity(a));
}
function bookingPolicyHtml(compact) {
  return `<aside class="booking-policy panel"><h3>Бронь и оплата</h3><ul class="items"><li>Бронь бесплатна до открытия оплаты или за два месяца до выезда — что наступит раньше.</li><li>До оплаты отмена без удержаний.</li><li>После оплаты место можно передать другому человеку не позднее чем за 7 дней.</li></ul>${compact ? '' : '<p class="notes"><a class="link" href="legal/policy.html" target="_blank" rel="noopener">Политика и оферта</a></p>'}</aside>`;
}
// Место на главной, с которого открыли карточку: «назад» возвращает к той же карточке, а не к началу раздела.
let homeReturn = null;
function rememberHomePlace(button) {
  const el = button.closest('.card');
  homeReturn = el
    ? {id: button.dataset.open, top: el.getBoundingClientRect().top, left: el.parentElement.scrollLeft}
    : {id: button.dataset.open, y: window.scrollY};
}
function returnHome(was) {
  const place = homeReturn?.id === was ? homeReturn : null;
  tab = 'trips';
  render();
  const card = document.getElementById(was);
  if (place && place.y !== undefined) window.scrollTo({top: place.y, behavior: 'instant'});
  else if (card) {
    if (place) card.parentElement.scrollLeft = place.left;
    else card.scrollIntoView({block: 'center', inline: 'center', behavior: 'instant'});
    if (place) window.scrollBy({top: card.getBoundingClientRect().top - place.top, behavior: 'instant'});
  } else window.scrollTo(0, 0);
}
function spaPush(fromHome = false) {
  try {
    if (openId && tab === 'trips') {
      history.scrollRestoration = 'manual'; // место на главной возвращаем сами: страница собирается заново
      history.pushState({tab, openId, fromHome}, '', '/trips/' + encodeURIComponent(openId));
    }
    else if (location.pathname.startsWith('/trips/')) history.pushState({tab, openId: openId || ''}, '', '/' + (HOME_TABS.has(tab) && tab !== 'trips' ? '#' + tab : ''));
  } catch { /* file:// */ }
}
function clipsOf(t) {
  return (t.videos || []).map(c => `<figure class="clip"><video controls playsinline preload="metadata" src="${safe(siteRoot(c.src))}"></video><figcaption>${safe(c.label)}</figcaption></figure>`).join('');
}
const foundersPhotos = ['photos/founders-01.jpg', 'photos/founders-03.jpg', 'photos/founders-05.jpg', 'photos/founders-02.jpg'];
function foundersCarouselHtml() {
  const slides = foundersPhotos.map((src, i) => `<figure class="carousel-slide"><img class="photo" src="${imgSrc(src) || siteRoot(src)}" alt="Екатерина и Никита — фото ${i + 1}"></figure>`).join('');
  return `<div class="founders-carousel"><button type="button" class="carousel-btn" data-carousel-prev aria-label="Предыдущее фото">‹</button><div class="carousel-track" tabindex="0">${slides}</div><button type="button" class="carousel-btn" data-carousel-next aria-label="Следующее фото">›</button></div>`;
}
const customTourCard = '<article class="card" id="custom"><div class="art"><img class="photo" src="photos/founders-03.jpg" alt=""><span class="tag">Индивидуально</span></div><div class="cardbody"><div class="meta">Под вашу компанию</div><h3>Индивидуальные туры</h3><p class="card-desc">Закрытые встречи, корпоративные выезды и обучение в природе Урала и России — программу соберёт Катя и команда.</p><div class="card-actions"><a class="link card-cta" href="${KATYA_TG}" target="_blank" rel="noopener noreferrer">Обсудить с Катей ↗</a></div></div></article>';
const hotels = [
  {name:'Шермонт', area:'Шерегеш, ул. Весенняя, 62', image:'photos/hotel-shermont.jpg', text:'Первый отель Шерегеша: видовые номера, своя горнолыжная инфраструктура, ресторан и круглосуточная забота о госте. Ближайшие аэропорты — Новокузнецк, Кемерово и Новосибирск. Здесь собираем закрытый флагман и отдельные деловые или активные заезды под компанию.'},
  {name:'Ключ-Камень', area:'д. Каменка, Чусовая', image:'photos/hotel-kluchkamen.jpg', text:'Загородный клуб на берегу Чусовой: домики на скалах, ресторан «Карасик», бани с чаном, эко-тропа и кинолокации. Точка старта собственных туров Ural Hearts на гидроциклах и удобная база для закрытых выездов.'},
  {name:'Сказка Алтая', area:'Чуйский тракт, 489-й км', image:'photos/hotel-skazka-altaya.jpg', text:'Парк-отель на берегу Катуни: 15 минут от Манжерока и около 30 минут от аэропорта Горно-Алтайска. Ресторан, термы, бани с чаном и площадки для мероприятий. В клубе это место звучит и как «Сказки Алтая».'},
  {name:'Hyatt Regency Ekaterinburg', area:'Екатеринбург, ул. Бориса Ельцина, 8', image:'photos/hotel-hyatt.jpg', text:'Пятизвёздочный Hyatt Regency на берегу Исети, в деловом центре города. Номера с видом на центр, рестораны, спа с бассейном и залы для встреч. Аэропорт Кольцово — около 22 км. Площадка для городских бизнес-событий и индивидуальных программ.'},
  {name:'Берлога · BearLog', area:'Риддер, посёлок Ульба, ул. Центральная, 11', image:'photos/hotel-berloga.jpg', text:'Бутик-отель у подножия Алтая: номера, именные коттеджи, спа, бани и ресторан. Открытый бассейн 25 метров работает с апреля по сентябрь. База горных снегоходных заездов и закрытых компаний.'},
  {name:'Экстрим клуб Юрма', area:'Ивдель, Северный Урал', image:'photos/hotel-extremeclub-yurma.png', text:'База активного отдыха в Свердловской области: снегоходы, квадроциклы, туры по Северному Уралу, проживание и инфраструктура для групп. Партнёр зимних и летних программ Ural Hearts.'},
  {name:'Хвоя парк', area:'Свердловская область, Заречный', image:'photos/hotel-hvoya-park.jpg', text:'Парк-отель «Хвоя» — круглогодичный акватермальный курорт на лесной территории: горячие бассейны, бани и термы, SPA, рестораны и разные форматы размещения. Партнёр для закрытых мероприятий и VIP-программ Ural Hearts.'}
];
const partners = [
  {name:'Шатуны96', logo:'brand/partners/shaty96-logo.png', text:'Экстрим-клуб из Ивделя: снегоходные и квадро-маршруты по Северному Уралу, база и гиды для зимних программ клуба.'},
  {name:'УГМК-Застройщик', logo:'brand/partners/ugmk-logo.png', text:'Девелопер жилых и городских проектов группы УГМК: партнёр по инфраструктуре и площадкам в регионе присутствия.'},
  {name:'Рестораны Ивана Печерского', logo:'brand/partners/pecherskiy-logo.png', tall:true, text:'Сеть ресторанов с авторской кухней: культ общего стола, банкеты и кейтеринг на мероприятиях сообщества.'},
  {name:'SledeXT', logo:'brand/partners/sledext-logo.png', text:'Туры на гидроциклах: техника, сопровождение и маршруты по воде — партнёр продуктов Ural Hearts на Чусовой и других реках.'},
  {name:'Moneymatika', logo:'brand/partners/moneymatika-logo.png', text:'Финансовые и бизнес-сервисы для предпринимателей: консультации и сопровождение решений для участников клуба.'},
  {name:'Твой личный Ювелир (Екатеринбург)', logo:'brand/partners/yuvelir-logo.png', tall:true, text:'Ювелирная мастерская: изделия на заказ и партнёрские подарки для гостей URAL HEARTS.'},
  {name:'Панарктикстар', logo:'brand/partners/panarcticstar-logo.png', tall:true, text:'Оператор северных и арктических направлений: круизы и экспедиции для расширения маршрутной линейки клуба.'},
  {name:'СОГАЗ', logo:'brand/partners/sogaz-logo.svg', text:'Страховая компания: партнёр по страхованию участников и рисков на маршрутах клуба.'}
];
const tourDiffs = [
  {title:'Проверенные участники', text:'Только активные, созидающие люди вокруг, никаких рисков оказаться в диких местах с деструктивным поведением. Люди, с которыми можно вместе активно отдыхать, кто всегда поможет и поддержит, с кем можно обсудить новый проект и создать его вместе после поездки.'},
  {title:'Конфиденциальность', text:'Во всех наших турах мы ценим конфиденциальность каждого участника и всегда публикуем любые фото вне сообщества только с письменного согласия участников. То, что было в турах, — остаётся в турах.'},
  {title:'Всё включено уровня Premium', text:'Начиная с трапа самолёта в поездке вам не нужно ни о чём заботиться: вас встретят, заселят, экипировка нужного размера уже будет ждать, ski pass в номере на нужные склоны, ваша техника уже на месте, заправлена, обслужена и готова, все активности тщательно продуманы и включены в ваш тур-пакет.'},
  {title:'Только лично проверенные партнёры', text:'Только лично проверенные партнёры и подрядчики, сервис с которыми тестируется и при необходимости улучшается до целевого уровня туров с Ural Hearts.'},
  {title:'Полная безопасность', text:'Все риски оцениваются заранее и принимаются адекватные меры по управлению ими: если вокруг дикие животные — рядом вооружённые егеря, гиды только проверенные, с лавинной подготовкой, если это актуально, и брифинг по безопасности для всех участников. Всегда продумана и заранее организована эвакуация, связь, аптечки — вы можете быть уверены, что для комфорта и безопасности у нас есть всё.'},
  {title:'Эксклюзив, не массовый продукт', text:'Мы не массовый продукт и не хотим масштабироваться: делаем эксклюзивные туры для наших друзей и партнёров, а новые люди попадают в туры с нами только по рекомендации или после интервью с основателями.'},
  {title:'Сервис, сервис и ещё раз сервис', text:'Несмотря на то, что всё включено и продумано до мелочей, — мы можем и сделаем для вас больше, если вы захотите что-то особенное.'}
];
function tripDiffHtml() {
  const items = tourDiffs.map((d, i) => `<article class="trip-diff-item"><span class="trip-diff-num" aria-hidden="true">${i + 1}</span><div><h3>${safe(d.title)}</h3><p>${safe(d.text)}</p></div></article>`).join('');
  return `<section class="trip-diff" id="trip-diff" aria-labelledby="trip-diff-heading"><div class="subhead trip-diff-head"><h2 id="trip-diff-heading">Чем отличаются туры Ural Hearts от остальных туров?</h2></div><div class="trip-diff-grid">${items}</div></section>`;
}
function partnersGridHtml() {
  const cards = partners.map(p => `<article class="partner-card"><div class="partner-logo-box"><img class="partner-logo${p.tall ? ' partner-logo--tall' : ''}" src="${safe(siteRoot(p.logo))}" alt="${safe(p.name)}"></div><h3>${safe(p.name)}</h3><p>${safe(p.text)}</p></article>`).join('');
  return `<p class="notes partners-lead">Компании и бренды, с которыми мы строим маршруты, сервис на площадке и впечатления для гостей. Обозначения партнёров принадлежат их правообладателям.</p><div class="partners-grid">${cards}</div>`;
}
function hotelCardsHtml() {
  return hotels.map(h => {
    const src = h.image?.startsWith('brand/') ? siteRoot(h.image) : imgSrc(h.image);
    const title = h.url ? `<h3><a class="link" href="${safe(h.url)}" target="_blank" rel="noopener noreferrer">${safe(h.name)} ↗</a></h3>` : `<h3>${safe(h.name)}</h3>`;
    return `<article class="card"><div class="art">${src ? `<img class="photo" ${srcAttrs(src)} alt="${safe(h.name)}" loading="lazy" decoding="async">` : '<div class="art-fallback">Фото отеля добавим</div>'}</div><div class="cardbody"><div class="meta">${safe(h.area)}</div>${title}<p class="card-desc">${safe(h.text)}</p></div></article>`;
  }).join('');
}
function foundersAboutHtml() {
  return `<section class="about" id="about"><div><div class="eyebrow">Основатели</div><h2>Екатерина и Никита</h2><p>Мы переехали на Урал, и он покорил наши сердца. Здесь мы основали URAL HEARTS — компанию, которая дарит впечатления и эмоции.</p><p>В сообществе друзья и друзья друзей поднимаются в труднодоступные красивые места — в комфорте, с заботой и высоким сервисом на маршруте и за общим столом.</p><p>Мы собираем близких по духу предпринимателей и активных людей из бизнеса, чтобы после поездки оставались новые связи и идеи для роста.</p></div>${foundersCarouselHtml()}</section>`;
}
function teamSectionHtml() {
  return `<section class="team" id="team"><div class="subhead"><h2>Наша команда</h2></div><div class="team-grid"><article class="team-card"><div class="team-photo"><img class="photo" src="photos/team-kristina.jpg" alt="Кристина"></div><h3>Кристина</h3><p>Системный мозг нашего бизнеса: управляет всеми операционными процессами до и во время мероприятий. Сделать из хаоса упорядоченный набор данных, чтобы не запутаться, кому какие лыжи, а кому какой снегоход, — это её.</p></article><article class="team-card"><div class="team-photo"><img class="photo" src="photos/team-daniil.jpg" alt="Даниил"></div><h3>Даниил</h3><p>Сила и мощь нашего сообщества, для которого нет преград, чтобы каждый гость всегда получал то, что хочет.</p></article></div></section>`;
}
function renderPartners(show = true) {
  const el = $('#partners'); if (!el) return;
  if (!show) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="subhead"><h2 id="partners-heading">Наши партнёры</h2></div>${partnersGridHtml()}`;
}
// Отзывы гостей — дословно из сообщений в чатах (присланы клубом 16.12). Текстом, а не картинкой: чётко на любом экране.
const guestReviews = [
  {text:'Спасибо всем. Мы долетели до Питера. Хочу сказать большое спасибо за эмоции, впечатления, компанию нереально вкусную еду и напитки). Все было очень качественно организовано!! Спасибо Никита и Катя, за возможность и отношение , вы крутые !!!'},
  {text:'ребята, вот что хочется сказать после Дятлова:\nво-первых, вы @Nesuhov @ekaterina_toloknova_Ural_hearts огромные молодцы. Затащить организацию такого мероприятия вообще без каких-либо проволочек, привезти всех туда-обратно вовремя - это высокий класс, тем более всего лишь для второго раза.\nдальше, для тех, кто выбирает ехать или нет: формат отличный - всего 4 дня, декорации меняются быстро, все интенсивно и без проседаний. Путь туда убойно красивый, тайга at its best. Подъем на квадриках спокойный, экстрима нет. Ну и в целом уровень люксовости всего зашкаливает: кормят повара, бани на каждом привале, как будто в шале приехал.\nВ общем хороший вариант на 4 дня забыть о работе для любителей премиум туризма, где не надо ставить палатки и мыть свою посуду'},
  {reply:{author:'Екатерина Толокнова - URAL HEARTS', text:'Всем спасибо, ребят огромное! П…'}, text:'Да, это было реально круто!!\nРыба в машине, алкобус, лось на сене, сырники в глуши, дорога на перевал, кипящая Росомаха и горяченный руль, пробитое колесо и чудесный борщ, баня и пельмени!!!'},
  {text:'Друзья, побывать на перевале было моим желаниям с тех пор, как я однажды прочитала про эту историю.\n\nТо, что оно (желание 😎), может быть реализовано таким красивым, подготовленным и интересным образом еще и в такой душевной компании- я даже на думала 🤩\n\nОгромное спасибо @ekaterina_toloknova_Ural_hearts и @Nesuhov\nВсе было шикарно!'},
  {text:'Катя, Никита, вам огромное спасибо! Это была крутая поездка! Вы - супер профессионалы! С меня хлеб 😉'},
  {text:'Катя, спасибо тебе и всей твоей команде! Работали на тоненького в экстремальных условиях, приближенным к боевым. У нас все получилось и я очень рад тому, что ты всегда нам помогала и будучи на приличном расстоянии, твое присутствие ощущалось всегда! Словами не передать всю мою, нашу благодарность!🙏'},
  {text:'Всем огромное спасибо!\nВсе было великолепно! Рад знакомству! Катя и Никита, все было прекрасно! 👍🤝'},
  {text:'Это было незабываемо и останется в памяти на всю жизнь 🏕️🍾🇷🇺\n\nОгромное спасибо @ekaterina_toloknova_Ural_hearts и @Nesuhov'}
];
const reviewTextHtml = text => safe(text).replace(/@[A-Za-z0-9_]+/g, m => `<span class="review-mention">${m}</span>`);
function reviewsCarouselHtml() {
  const slides = guestReviews.map((r, i) => `<figure class="review-slide carousel-slide" aria-label="Отзыв ${i + 1} из ${guestReviews.length}"><blockquote class="review-bubble${r.text.length > 600 ? ' review-bubble--long' : ''}">${r.reply ? `<p class="review-reply"><b>${safe(r.reply.author)}</b><span>${safe(r.reply.text)}</span></p>` : ''}<p class="review-text">${reviewTextHtml(r.text)}</p></blockquote></figure>`).join('');
  return `<div class="reviews-carousel"><button type="button" class="carousel-btn review-nav" data-carousel-prev aria-label="Предыдущий отзыв">‹</button><div class="carousel-track review-track" tabindex="0">${slides}</div><button type="button" class="carousel-btn review-nav" data-carousel-next aria-label="Следующий отзыв">›</button></div>`;
}
function renderReviewsHome(show = true) {
  const el = $('#reviews-home'); if (!el) return;
  if (!show) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="subhead reviews-head"><h2 id="reviews-home-heading">О нас говорят</h2></div>${reviewsCarouselHtml()}<p class="notes reviews-foot">Сообщения гостей из чатов и мессенджеров.</p>`;
}
const merchIntro = 'Мы создаём мерч с учётом нашего опыта эксплуатации в турах, сотрудничая только с проверенными производителями и выбирая для вас лучшие ткани, фурнитуру и дизайны для вашего комфорта. Бонусом — члены сообщества всегда могут легко найти друг друга в любой точке мира.';
const merchPartner = {name:'TORRHET', url:'https://torrhet.ru/', logo:'brand/partners/torrhet-logo.png', text:'Магазин специализированной экипировки для экстремальных туров: Klim, FXR, Finntrail и собственный бренд TORRHET. Партнёр клуба по подбору техники и экипировки на маршруте.'};
const merchById = id => merchItems.find(m => m.id === id);
function loadMerchCart() {
  try { merchCart = JSON.parse(localStorage.getItem(MERCH_CART_KEY) || '[]'); } catch { merchCart = []; }
  merchCart = merchCart.filter(row => merchById(row.id));
}
function saveMerchCart() { localStorage.setItem(MERCH_CART_KEY, JSON.stringify(merchCart)); }
function lineAmount(row) {
  const item = merchById(row.id);
  if (!item) return 0;
  return item.amount ?? 0;
}
function cartCount() { return merchCart.reduce((n, row) => n + (row.qty || 1), 0); }
function cartTotalRub() { return merchCart.reduce((sum, row) => sum + lineAmount(row) * (row.qty || 1), 0); }
function merchFormatRub(n) { return new Intl.NumberFormat('ru-RU').format(n) + ' ₽'; }
function addMerchToCart(id) {
  const item = merchById(id);
  if (!item) return;
  if (item.amount == null) { toast('Цену на этот товар уточните у клуба.'); return; }
  const hit = merchCart.find(r => r.id === id);
  if (hit) hit.qty = (hit.qty || 1) + 1;
  else merchCart.push({id, qty:1, size:'', color:''});
  saveMerchCart();
  toast('Добавили в корзину');
  if (HOME_TABS.has(tab) && !openId) render();
}
function merchPhotosHtml(item) {
  if (item.photos.length < 2) return `<div class="merch-photo"><img class="photo" src="${imgSrc(item.photos[0])}" alt="${safe(item.name)}"></div>`;
  const slides = item.photos.map(p => `<figure class="merch-carousel-slide carousel-slide"><img class="photo" src="${imgSrc(p)}" alt="${safe(item.name)}"></figure>`).join('');
  return `<div class="merch-photo merch-carousel"><button type="button" class="carousel-btn merch-carousel-btn" data-carousel-prev aria-label="Предыдущее фото">‹</button><div class="merch-carousel-track carousel-track" tabindex="0">${slides}</div><button type="button" class="carousel-btn merch-carousel-btn" data-carousel-next aria-label="Следующее фото">›</button></div>`;
}
function merchCard(m) {
  const canBuy = m.amount != null;
  const buy = canBuy
    ? `<button type="button" class="btn btn-sm merch-add" data-merch-add="${safe(m.id)}" aria-label="Заказать">Заказать</button>`
    : `<span class="merch-on-request">По запросу</span>`;
  return `<article class="merch-card">${merchPhotosHtml(m)}<div class="merch-body"><h3>${safe(m.name)}</h3><p class="merch-desc">${safe(m.desc)}</p><div class="merch-buy"><p class="merch-price">${safe(m.priceLabel)}</p>${buy}</div></div></article>`;
}
function merchCartLinesHtml() {
  if (!merchCart.length) return '<p class="notes">Корзина пуста.</p>';
  return `<ul class="merch-cart-lines">${merchCart.map((row, i) => {
    const item = merchById(row.id);
    const unit = lineAmount(row);
    const ref = unit ? `<span class="notes">${safe(uhT('merchRefPrice', {price: merchFormatRub(unit)}))}</span>` : '';
    return `<li class="merch-cart-line"><b>${safe(item?.name || row.id)}</b>${ref}<span>× ${row.qty || 1}</span><div class="row inline"><button type="button" class="btn alt btn-sm" data-cart-qty="${i}" data-delta="-1">−</button><span>${row.qty || 1}</span><button type="button" class="btn alt btn-sm" data-cart-qty="${i}" data-delta="1">+</button><button type="button" class="link" data-cart-remove="${i}">убрать</button></div></li>`;
  }).join('')}</ul><p class="notes">${safe(uhT('merchNotice'))}</p>`;
}
function openMerchCart(step = 'cart') {
  if (step === 'cart') {
    modal(`<h2>${safe(uhT('merchListTitle'))}</h2>${merchCartLinesHtml()}<div class="actions">${merchCart.length ? `<button type="button" class="btn" data-act="merch-checkout">${safe(uhT('merchSubmit'))}</button>` : ''}<button type="button" class="btn alt" data-act="close">Продолжить выбор</button></div>`);
    return;
  }
  if (step === 'checkout') {
    const lines = merchCart.map((row, i) => {
      const item = merchById(row.id);
      return `<fieldset class="merch-res-line"><legend>${safe(item?.name || row.id)} × ${row.qty || 1}</legend>
        <div class="row inline"><label>Размер<input name="size_${i}" maxlength="40" value="${safe(row.size || '')}"></label>
        <label>Цвет<input name="color_${i}" maxlength="40" value="${safe(row.color || '')}"></label></div>
        <label>Комментарий<input name="note_${i}" maxlength="200" placeholder="По желанию"></label></fieldset>`;
    }).join('');
    modal(`<h2>Бронь мерча</h2><p class="notes">${safe(uhT('merchNotice'))}</p>
      <form id="merch-checkout">${lines}
      <label for="merch-name">Как к вам обращаться</label><input id="merch-name" name="contactName" required maxlength="120" value="">
      <label for="merch-phone">Телефон</label><input id="merch-phone" name="contactPhone" required maxlength="20" autocomplete="tel" placeholder="+7 900 000-00-00">
      <label for="merch-pickup">Где удобно получить</label><select id="merch-pickup" name="pickupMode" required><option value="trip">На ближайшей поездке</option><option value="office">В офисе клуба, Екатеринбург</option><option value="club">Согласуем с клубом</option></select>
      <label for="merch-pickup-note">Уточнение по выдаче</label><input id="merch-pickup-note" name="pickupLabel" maxlength="200" placeholder="Необязательно">
      <label for="merch-comment">Общий комментарий</label><textarea id="merch-comment" name="comment" maxlength="1000" rows="2"></textarea>
      <p class="error" role="alert"></p><button class="btn" type="submit">${safe(uhT('merchSubmit'))}</button></form>
      <button class="link" type="button" data-act="open-merch-cart">← Назад</button>`);
    return;
  }
}
/** Собирает из корзины и формы сообщение Кате (ТЗ п. 3: бронь мерча — заявка без оплаты). */
function submitMerchReservation(form) {
  const err = form.querySelector('.error');
  const field = name => form.elements[name]?.value.trim() || '';
  const contactName = field('contactName');
  const contactPhone = field('contactPhone');
  if (!merchCart.length) { err.textContent = 'Корзина пуста.'; return; }
  if (!contactName || !contactPhone) { err.textContent = 'Укажите имя и телефон.'; return; }
  if (!phoneDigitsOk(contactPhone)) { err.textContent = uhT('errPhoneFormat'); return; }
  err.textContent = '';
  const pickup = {trip: 'на ближайшей поездке', office: 'в офисе клуба, Екатеринбург', club: 'согласуем с клубом'}[field('pickupMode')] || '';
  const items = merchCart.map((row, i) => {
    const item = merchById(row.id);
    const qty = row.qty || 1;
    const unit = lineAmount(row);
    const extra = [field(`size_${i}`) && `размер ${field(`size_${i}`)}`, field(`color_${i}`) && `цвет ${field(`color_${i}`)}`, field(`note_${i}`)].filter(Boolean).join(', ');
    return `• ${item?.name || row.id} × ${qty}${unit ? ` — ${merchFormatRub(unit * qty)}` : ''}${extra ? ` (${extra})` : ''}`;
  });
  const total = cartTotalRub();
  const details = [
    total ? `Итого по сайту: ${merchFormatRub(total)}` : '',
    `Получить: ${[pickup, field('pickupLabel')].filter(Boolean).join(', ')}`,
    field('comment') ? `Комментарий: ${field('comment')}` : ''
  ].filter(Boolean);
  const msg = ['Здравствуйте, Катя! Хочу забронировать мерч Ural Hearts.', '', ...items, ...details, '', `Имя: ${contactName}`, `Телефон: ${contactPhone}`].join('\n');
  katyaSendModal('Бронь мерча', msg, uhT('merchNotice'));
  merchCart = [];
  saveMerchCart();
  if (!openId) render();
}
function merchSectionHtml() {
  loadMerchCart();
  const p = merchPartner;
  const cartBtn = `<button type="button" class="btn merch-cart-open" data-act="open-merch-cart" aria-label="Открыть корзину"><img class="merch-cart-ico" src="brand/social/icon-cart.svg" alt="" width="18" height="18">Корзина<span class="merch-cart-badge">${cartCount()}</span></button>`;
  return `${heading('Магазин', 'Фирменный мерч')}
    <div class="merch-toolbar">${cartBtn}</div><p class="lead merch-intro">${safe(merchIntro)}</p><section class="merch-grid" aria-label="Каталог мерча">${merchItems.map(merchCard).join('')}</section>
    <section class="merch-partner" aria-labelledby="merch-partner-heading"><div class="subhead"><h2 id="merch-partner-heading">Партнёр по экипировке</h2></div><article class="merch-partner-card"><a class="merch-partner-logo" href="${safe(p.url)}" target="_blank" rel="noopener"><img class="partner-logo" src="${safe(p.logo)}" alt="${safe(p.name)}"></a><div><h3><a class="link" href="${safe(p.url)}" target="_blank" rel="noopener">${safe(p.name)}</a></h3><p>${safe(p.text)}</p></div></article></section>`;
}
function cardLabel(t) {
  if (t.section === 'archive') return 'Архив';
  if (t.section === 'regular') return 'Регулярно';
  if (t.section === 'events') return 'Мероприятие';
  if (t.section === 'jetski') return 'Гидроциклы';
  return t.categories?.[0] || t.kind;
}
function homeTripList(list) {
  return list.filter(t => !HOME_CATALOG_SECTIONS.has(t.section));
}
function tripKatyaPanelHtml(t) {
  const sec = t.section || 'calendar';
  if (sec === 'events') return '';
  return `<div class="katya-sheet-bar">${katyaContactBtn('btn')}</div>`;
}
function card(t) {
  const jetskiBook = t.id === 'jetski-chusovaya';
  const inquiry = INQUIRY_TRIPS.has(t.id);
  const soon = !jetskiBook && !inquiry && t.booking === 'soon';
  const verb = jetskiBook ? 'Купить' : inquiry ? 'Подробнее' : t.section === 'archive' ? 'Хочу повторить' : soon ? 'Подробнее' : 'Записаться';
  return `<article class="card" id="${safe(t.id)}"><div class="art">${art(t)}<span class="tag">${safe(cardLabel(t))}</span></div><div class="cardbody"><div class="meta">${safe(t.dates)}</div><h3>${safe(t.name)}</h3><p class="card-desc">${safe(t.desc)}</p><div class="card-actions"><button class="link card-cta" type="button" data-open="${safe(t.id)}">${verb} ↗</button></div></div></article>`;
}
function tripAction(t) {
  if (INQUIRY_TRIPS.has(t.id)) return katyaContactBtn('btn');
  const repeat = t.section === 'archive';
  const verb = repeat ? 'Хочу повторить' : 'Записаться';
  if (t.booking === 'soon') return '<p class="notes">Запись откроется на следующей неделе.</p>';
  return `<a class="btn" href="${KATYA_TG}" target="_blank" rel="noopener noreferrer">${verb}</a>`;
}
function activityGroups(trip) {
  const groups = [];
  const seen = new Set();
  for (const act of trip.activities || []) {
    const name = (act.group || '').trim();
    if (!name) { groups.push({name:'', items:[act]}); continue; }
    if (seen.has(name)) continue;
    seen.add(name);
    groups.push({name, items:(trip.activities || []).filter(a => (a.group || '').trim() === name)});
  }
  return groups;
}
function activityTitle(trip, activityId) {
  if (!activityId || !trip) return '';
  return (trip.activities || []).find(a => a.id === activityId)?.title || '';
}
function activityGuides(act) {
  if (Array.isArray(act?.guides) && act.guides.length) return act.guides;
  if (act?.guide) return [{id:'gd-legacy', name:act.guide, kind:'solo'}];
  return [];
}
function guideOptionLabel(g) {
  return `${g.name}${g.kind === 'group' ? ' · группа' : ' · личный'}`;
}
function parsePlanActivityIds(raw) {
  if (!raw) return [];
  return String(raw).split(',').map(s => s.trim()).filter(Boolean);
}
function rowActivityIds(row) {
  if (row.activityIds?.length) return row.activityIds;
  return row.activityId ? [row.activityId] : [];
}
function activityTitles(trip, ids) {
  return rowActivityIds({activityIds: ids}).map(id => activityTitle(trip, id)).filter(Boolean).join(', ');
}
function programRows(plan) {
  return (plan || []).map((line, i) => {
    const parts = String(line).split('\t');
    if (parts.length >= 4) {
      const ids = parsePlanActivityIds(parts[3]);
      return {day:parts[0], time:parts[1], text:parts[2], activityIds:ids, slotKey:parts[4] || `s${i}`};
    }
    if (parts.length >= 3) return {day:parts[0], time:parts[1], text:parts.slice(2).join('\t'), activityIds:[], slotKey:`s${i}`};
    const timed = String(line).match(/^(\d{1,2}:\d{2}(?:\s*[–—-]\s*\d{1,2}:\d{2})?)\s+(.+)$/);
    if (timed) return {day:'', time:timed[1], text:timed[2], activityIds:[], slotKey:`s${i}`};
    return {day:'', time:'', text:String(line), activityIds:[], slotKey:`s${i}`};
  });
}
function infoSectionsHtml(sections) {
  return (sections || []).map(s => {
    let block = '';
    if (s.heading) block += `<h2>${safe(s.heading)}</h2>`;
    if (s.paragraph) block += `<p>${safe(s.paragraph)}</p>`;
    if (s.items?.length) block += `<ul class="items">${s.items.map(item => `<li>${safe(item)}</li>`).join('')}</ul>`;
    return block;
  }).join('');
}
function tripDetailBody(t) {
  if ((t.infoSections || []).length) return infoSectionsHtml(t.infoSections);
  return `<h2>Программа</h2>${programTable(t.plan, t)}`;
}
function programTable(plan, trip) {
  const rows = programRows(plan).filter(row => row.day || row.time || row.text || rowActivityIds(row).length);
  if (!rows.length) return '<p class="notes">Почасовую программу штаб добавит в кабинете.</p>';
  const showAct = (trip?.activities || []).length > 0;
  const actHead = showAct ? '<th>Активности</th>' : '';
  return `<table class="program program-timeline"><thead><tr><th>День</th><th>Время</th><th>Что происходит</th>${actHead}</tr></thead><tbody>${rows.map(row => `<tr><td>${safe(row.day)}</td><td>${safe(row.time)}</td><td class="program-what">${safe(row.text)}</td>${showAct ? `<td class="program-acts">${safe(activityTitles(trip, rowActivityIds(row)))}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function renderTripPage(t) {
  document.title = `${t.name} · URAL HEARTS`;
  let meta = document.querySelector('meta[name="description"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
  meta.content = String(t.desc || t.name).slice(0, 160);
  const photos = [t.image, ...(t.photos || [])].map(imgSrc).filter(Boolean);
  const sport = sportActivities(t);
  const groups = activityGroups({...t, activities: sport}).filter(g => g.name);
  const loose = sport.filter(a => !(a.group || '').trim());
  const priceLine = tripPricePublicLine(t);
  const facts = [t.dates, t.days ? t.days + ' дн.' : '', t.area, priceLine, ...(t.categories || [])].filter(Boolean);
  main.innerHTML = `<article class="sheet" data-trip="${safe(t.id)}"><button class="link" type="button" data-act="sheet-back">← Все поездки</button>
    ${photos[0] ? `<div class="sheet-hero"><img class="photo" src="${photos[0]}" alt="${safe(t.name)}" decoding="async" fetchpriority="high"${coverCropStyle(t.image)}></div>` : ''}
    <div class="facts">${facts.map(f => `<span class="fact">${safe(f)}</span>`).join('')}</div>
    <h1>${safe(t.name)}</h1><p class="lead">${safe(t.desc)}</p>
    ${tripDetailBody(t)}
    ${(groups.length || loose.length) ? `<h2>Виды активностей</h2><p class="notes">Спорт и техника — выбор после бронирования в личном кабинете. Завтраки, ужины и баня входят в программу дня.</p>${groups.map(g => `<p><b>${safe(g.name)}</b></p><ul class="items">${g.items.map(a => `<li>${safe(a.title)}${activityGuides(a).length ? ` — ${activityGuides(a).map(guideOptionLabel).map(safe).join(', ')}` : ''}</li>`).join('')}</ul>`).join('')}${loose.length ? `<ul class="items">${loose.map(a => `<li>${safe(a.title)}${activityGuides(a).length ? ` — ${activityGuides(a).map(guideOptionLabel).map(safe).join(', ')}` : ''}</li>`).join('')}</ul>` : ''}` : ''}
    ${(t.packing || []).length ? `<h2>Что взять с собой</h2><ul class="items">${t.packing.map(s => `<li>${safe(s)}</li>`).join('')}</ul>` : ''}
    ${t.flights ? `<h2>Как добраться</h2><p>${safe(t.flights)}</p>` : ''}
    ${t.videos?.length ? `<h2>Видео</h2><div class="clips">${clipsOf(t)}</div>` : ''}
    ${photos.length ? `<h2>Фотографии</h2><div class="gallery grid">${photos.map((p, i) => `<img class="photo" ${srcAttrs(p)} ${LIGHTBOX_ATTRS} alt="${safe(t.name)}"${i ? ' loading="lazy" decoding="async"' : ' decoding="async"'}${i === 0 ? coverCropStyle(t.image) : ''}>`).join('')}</div>` : ''}
    ${(t.reviews || []).length ? `<h2>Отзывы</h2>${t.reviews.map(r => `<p><b>${safe(r.author)}</b><br>${safe(r.text)}</p>`).join('')}` : ''}
    <div class="actions">${tripAction(t)}</div>${bookingPolicyHtml(true)}${tripKatyaPanelHtml(t)}</article>`;
}
function eventsSectionHtml() {
  const items = ordered().filter(t => t.section === 'events');
  if (!items.length) return '';
  return `<div class="heading heading-tight"><h1 id="home-events-heading">Мероприятия</h1></div>`
    + `<p class="notes events-intro">Корпоративы на технике, гастрономия на природе и аренда площадки под ключ.</p>`
    + `<section class="cards cards-events">${items.map(card).join('')}</section>`;
}
const jetskiTrainingCardHtml = () => {
  const src = imgSrc('photos/jetski-katya-training.jpg');
  const img = src
    ? `<img class="photo" src="${src}" alt="Катя на стоячем гидроцикле — индивидуальные тренировки" decoding="async" loading="lazy">`
    : '<div class="art-fallback">Фото добавим</div>';
  return `<article class="card" id="jetski-training"><div class="art">${img}<span class="tag">Гидроциклы</span></div><div class="cardbody"><div class="meta">Только Свердловская область</div><h3>Индивидуальные тренировки на стоячих гидроциклах</h3><p class="card-desc">Для новичков и опытных райдеров: разбор техники, безопасность и практика на воде. Программу и площадку подбирает Катя.</p><div class="card-actions"><a class="link card-cta" href="${KATYA_TG}" target="_blank" rel="noopener noreferrer">Связаться с Катей ↗</a></div></div></article>`;
};
function jetskiKatyaAsideHtml() {
  const katyaShot = imgSrc('photos/jetski-katya-freestyle.jpg');
  const katyaImg = katyaShot
    ? `<img class="photo" src="${katyaShot}" alt="Катя — фристайл на гидроцикле" decoding="async" loading="lazy">`
    : '<div class="art-fallback">Фото</div>';
  return `<article class="card jetski-home-katya" aria-label="Организатор гидроциклных программ"><div class="art">${katyaImg}</div>`
    + `<div class="cardbody"><p class="card-desc jetski-katya-about">Туры организует <b>Катя</b> — вице-чемпионка мира, чемпионка Европы, четырёхкратная чемпионка России по фристайлу на стоячих гидроциклах.</p></div></article>`;
}
function jetskiHomeSectionHtml() {
  const t = productById('jetski-chusovaya');
  const cols = [t ? card(t) : '', jetskiTrainingCardHtml(), jetskiKatyaAsideHtml()].filter(Boolean).join('');
  if (!cols) return '';
  return `<div class="heading heading-tight"><h1 id="home-jetski-heading">Гидроциклы</h1></div>`
    + `<div class="jetski-home-layout" aria-label="Гидроциклы">${cols}</div>`;
}
function tripsSectionHtml() {
  const kinds = ['Все', ...tripCategories];
  if (!kinds.includes(filter)) filter = 'Все';
  const hero = homeTripList(ordered()).find(t => t.featured) || homeTripList(ordered())[0];
  const match = t => filter === 'Все' || (t.categories || []).includes(filter);
  const list = homeTripList(ordered().filter(match));
  const group = (title, items, suffix = '') => {
    const body = items.map(card).join('') + suffix;
    if (!body) return '';
    return title ? `<div class="subhead"><h2>${title}</h2></div><section class="cards">${body}</section>` : `<section class="cards">${body}</section>`;
  };
  const calendarItems = list.filter(t => (t.section || 'calendar') === 'calendar');
  const grids = filter === 'Все'
    ? group('', calendarItems)
      + group('Регулярные туры', list.filter(t => t.section === 'regular'), customTourCard)
      + group('Архив поездок', list.filter(t => t.section === 'archive'))
    : `<section class="cards">${list.map(card).join('') || '<p class="empty">В этой категории пока нет выездов.</p>'}</section>`;
  return (hero ? `<section class="hero hero-home-top" aria-label="Избранная поездка"${hero.image ? ` style="--hero:url('${safe(imgSrc(hero.image))}')"` : ''}>${hero.heroVideo ? `<video class="hero-video" autoplay muted loop playsinline poster="${safe(imgSrc(hero.image))}" src="${safe(siteRoot(hero.heroVideo))}"></video>` : ''}<div class="hero-content"><div class="kicker">${safe(hero.dates)} · ${safe(hero.area)}</div><h2>${safe(hero.name)}</h2><p>${safe(hero.desc)}</p><button class="btn light" type="button" data-open="${safe(hero.id)}">${hero.booking === 'soon' ? 'Подробнее' : 'Записаться'} <span>↗</span></button></div><span class="hero-index">UH</span></section>` : '')
    + `<div class="subhead"><h2>Категории туров</h2><div class="filters">${kinds.map(f => `<button type="button" aria-pressed="${filter === f}" class="filter ${filter === f ? 'active' : ''}" data-filter="${safe(f)}">${safe(f)}</button>`).join('')}</div></div>${grids}`;
}
function homeFootnotesHtml() {
  return `<section class="home-footnotes" id="home-footnotes" aria-label="Условия и примечания">`
    + `<p class="notes">${safe(uhT('homePriceNote'))}</p>`
    + bookingPolicyHtml(true)
    + `</section>`;
}
function aboutSectionHtml() {
  return tripDiffHtml() + foundersAboutHtml() + teamSectionHtml()
    + `<div class="subhead" id="hotels"><h2>Партнёрские отели</h2></div><p class="notes">В наших отелях-партнёрах мы можем провести личные и корпоративные мероприятия и собрать VIP-продукт на эксклюзивных условиях. Факты и снимки отелей — с их официальных сайтов.</p><section class="hotels">${hotelCardsHtml()}</section>`;
}
function partnersSectionHtml() {
  return `<div class="subhead"><h2 id="partners-heading">Партнёры</h2></div>${partnersGridHtml()}`;
}
function reviewsSectionHtml() {
  return `<div class="subhead reviews-head"><h2 id="reviews-home-heading">О нас говорят</h2></div>${reviewsCarouselHtml()}<p class="notes reviews-foot">Сообщения гостей из чатов и мессенджеров.</p>`;
}
function giftSectionHtml() {
  const photo = imgSrc('photos/gift-certificate.jpg');
  return `<article class="gift-home gift-home-split">`
    + (photo ? `<div class="gift-home-visual"><img class="photo gift-home-photo" src="${photo}" alt="Подарочный сертификат Ural Hearts" decoding="async" loading="lazy"></div>` : '')
    + `<div class="gift-home-copy"><h2 id="gift-home-heading">${safe(uhT('giftTitle'))}</h2><p class="lead">${safe(uhT('giftText'))}</p><a class="btn" href="${KATYA_TG}" target="_blank" rel="noopener noreferrer">${safe(uhT('giftBtn'))}</a></div></article>`;
}
function applySpaRoute() {
  const path = (location.pathname || '/').replace(/\/$/, '') || '/';
  const m = /^\/trips\/([a-z0-9-]+)$/.exec(path);
  if (m) { openId = m[1]; tab = 'trips'; return; }
  const hash = location.hash.slice(1);
  if (HOME_TABS.has(hash)) {
    tab = hash;
    // прямая ссылка на раздел (uralhearts.ru/#reviews) открывается сразу на нём
    if (hash !== 'trips') { homeScrollAfterRender = hash; homeScrollInstant = true; }
  }
}
function renderHome() {
  main.innerHTML = `<section class="home-section" id="home-trips" aria-label="Поездки">${tripsSectionHtml()}</section>`
    + `<section class="home-section" id="home-events" aria-labelledby="home-events-heading">${eventsSectionHtml()}</section>`
    + `<section class="home-section" id="home-jetski" aria-labelledby="home-jetski-heading">${jetskiHomeSectionHtml()}</section>`
    + `<section class="home-section" id="home-about" aria-label="О нас">${aboutSectionHtml()}</section>`
    + `<section class="home-section" id="home-merch" aria-label="Мерч">${merchSectionHtml()}</section>`
    + `<section class="home-section" id="home-gift" aria-label="Сертификат">${giftSectionHtml()}</section>`
    + `<section class="home-section partners-band" id="home-partners" aria-labelledby="partners-heading">${partnersSectionHtml()}</section>`
    + `<section class="home-section reviews-band" id="home-reviews" aria-labelledby="reviews-home-heading">${reviewsSectionHtml()}</section>`
    + homeFootnotesHtml();
}
// Просмотр фото галереи на весь экран: стрелки, свайп, счётчик, закрытие по Esc, крестику или фону.
const lightbox = {dialog: /** @type {HTMLDialogElement | null} */ (null), photos: /** @type {string[]} */ ([]), alt: '', index: 0};
function lightboxDialog() {
  if (lightbox.dialog) return lightbox.dialog;
  const d = document.createElement('dialog');
  d.className = 'lightbox';
  d.setAttribute('aria-label', 'Просмотр фото');
  d.innerHTML = '<figure class="lightbox-stage"><img class="lightbox-img" alt=""></figure>'
    + '<p class="lightbox-count" aria-live="polite"></p>'
    + '<button type="button" class="lightbox-btn lightbox-close" data-lightbox="close" aria-label="Закрыть">×</button>'
    + '<button type="button" class="lightbox-btn lightbox-prev" data-lightbox="prev" aria-label="Предыдущее фото">‹</button>'
    + '<button type="button" class="lightbox-btn lightbox-next" data-lightbox="next" aria-label="Следующее фото">›</button>';
  d.addEventListener('click', e => {
    const act = /** @type {HTMLElement} */ (e.target).closest('[data-lightbox]')?.getAttribute('data-lightbox');
    if (act === 'prev' || act === 'next') showLightboxPhoto(lightbox.index + (act === 'next' ? 1 : -1));
    // крестик или нажатие мимо фото и кнопок
    else if (act === 'close' || !/** @type {HTMLElement} */ (e.target).closest('.lightbox-img, .lightbox-btn')) d.close();
  });
  d.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); showLightboxPhoto(lightbox.index + (e.key === 'ArrowRight' ? 1 : -1)); }
  });
  let startX = 0, startY = 0;
  d.addEventListener('pointerdown', e => { startX = e.clientX; startY = e.clientY; });
  d.addEventListener('pointerup', e => {
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (e.pointerType !== 'mouse' && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) showLightboxPhoto(lightbox.index + (dx < 0 ? 1 : -1));
  });
  d.addEventListener('close', () => document.documentElement.classList.remove('lightbox-open'));
  document.body.append(d);
  lightbox.dialog = d;
  return d;
}
function showLightboxPhoto(index) {
  const d = lightboxDialog(), n = lightbox.photos.length;
  lightbox.index = (index + n) % n;
  const img = /** @type {HTMLImageElement} */ (d.querySelector('.lightbox-img'));
  img.src = lightbox.photos[lightbox.index];
  img.alt = lightbox.alt;
  /** @type {HTMLElement} */ (d.querySelector('.lightbox-count')).textContent = n > 1 ? `${lightbox.index + 1} / ${n}` : '';
  d.classList.toggle('lightbox-single', n < 2);
  // соседние фото грузим заранее, чтобы листание было мгновенным
  if (n > 1) [1, -1].forEach(step => { new Image().src = lightbox.photos[(lightbox.index + step + n) % n]; });
}
/** @param {HTMLImageElement} photo */
function openLightbox(photo) {
  const all = /** @type {HTMLImageElement[]} */ ([...photo.closest('.gallery').querySelectorAll('[data-lightbox-photo]')]);
  lightbox.photos = all.map(img => img.dataset.full || img.currentSrc || img.src);
  lightbox.alt = photo.alt;
  const d = lightboxDialog();
  showLightboxPhoto(all.indexOf(photo));
  document.documentElement.classList.add('lightbox-open');
  if (!d.open) d.showModal();
}
document.addEventListener('click', e => {
  const photo = /** @type {HTMLElement} */ (e.target).closest('[data-lightbox-photo]');
  if (photo) openLightbox(/** @type {HTMLImageElement} */ (photo));
});
document.addEventListener('keydown', e => {
  const photo = /** @type {HTMLElement} */ (e.target).closest?.('[data-lightbox-photo]');
  if (photo && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLightbox(/** @type {HTMLImageElement} */ (photo)); }
});

// Фоновое видео главной не крутится, пока его не видно: прокрутка ниже не тратит силы на декодирование.
let heroVideoObserver = null;
function wireHeroVideo() {
  heroVideoObserver?.disconnect();
  const video = /** @type {HTMLVideoElement | null} */ (main.querySelector('.hero-video'));
  if (!video || !('IntersectionObserver' in window)) return;
  heroVideoObserver = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) video.play().catch(() => {}); else video.pause();
  });
  heroVideoObserver.observe(video);
}
function render() {
  document.querySelectorAll('nav [data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (openId && productById(openId)) {
    if (window.uhJetski?.BOOKING_TRIP === openId) window.uhJetski.renderPage(productById(openId), main);
    else renderTripPage(productById(openId));
  }
  else {
    if (!HOME_TABS.has(tab)) tab = 'trips';
    renderHome();
    wireHomeNavSpy();
    wireHeroVideo();
  }
  renderPartners(false);
  renderReviewsHome(false);
  const scrollTo = homeScrollAfterRender, instant = homeScrollInstant;
  homeScrollAfterRender = null; homeScrollInstant = false;
  if (scrollTo && HOME_TABS.has(scrollTo)) {
    requestAnimationFrame(() => scrollHomeSection(scrollTo, !instant && (scrollTo !== 'trips' || window.scrollY > 80)));
  }
}
document.addEventListener('click', e => {
  const carouselBtn = e.target.closest('[data-carousel-prev],[data-carousel-next]');
  if (carouselBtn) {
    const root = carouselBtn.closest('.founders-carousel, .reviews-carousel, .merch-carousel');
    const track = root?.querySelector('.carousel-track, .merch-carousel-track');
    if (track) {
      const step = track.querySelector('.carousel-slide, .merch-carousel-slide')?.clientWidth || track.clientWidth;
      track.scrollBy({left: carouselBtn.hasAttribute('data-carousel-prev') ? -step : step, behavior: 'smooth'});
    }
    return;
  }
  const addBtn = e.target.closest('[data-merch-add]');
  if (addBtn) { addMerchToCart(addBtn.dataset.merchAdd); return; }
  const b = e.target.closest('button, a.brand, a.footer-brand');
  if (!b) return;
  if (b.matches('.brand, .footer-brand')) { e.preventDefault(); go('trips'); return; }
  if (b.dataset.tab) { navSpyLockUntil = Date.now() + 2500; go(b.dataset.tab); return; }
  if (b.dataset.filter) { filter = b.dataset.filter; render(); return; }
  if (b.dataset.open) {
    const fromHome = !openId;
    if (fromHome) rememberHomePlace(b);
    openId = b.dataset.open;
    if (openId === window.uhJetski?.BOOKING_TRIP) window.uhJetski.resetDraft?.();
    tab = 'trips'; shut(); render(); spaPush(fromHome); window.scrollTo(0, 0);
    return;
  }
  if (b.dataset.jump) {
    if (openId) { openId = null; tab = 'trips'; render(); }
    if (b.dataset.jump === 'custom' && filter !== 'Все') { filter = 'Все'; render(); }
    else if (!HOME_TABS.has(tab)) { tab = 'trips'; render(); }
    requestAnimationFrame(() => document.getElementById(b.dataset.jump)?.scrollIntoView({behavior: 'smooth'}));
    return;
  }
  if (b.dataset.act === 'sheet-back') {
    // открыли с главной — шаг назад по истории, чтобы и кнопка браузера потом не возвращала в карточку
    if (history.state?.fromHome) { history.back(); return; }
    const was = openId;
    openId = null;
    returnHome(was);
    history.replaceState({}, '', '/');
    return;
  }
  if (b.dataset.act === 'open-merch-cart') { openMerchCart('cart'); return; }
  if (b.dataset.act === 'merch-checkout') { openMerchCart('checkout'); return; }
  if (b.dataset.cartRemove !== undefined) {
    merchCart.splice(Number(b.dataset.cartRemove), 1); saveMerchCart();
    openMerchCart('cart'); if (!openId) render();
    return;
  }
  if (b.dataset.cartQty !== undefined) {
    const row = merchCart[Number(b.dataset.cartQty)];
    if (!row) return;
    row.qty = Math.max(1, (row.qty || 1) + Number(b.dataset.delta)); saveMerchCart();
    openMerchCart('cart'); if (!openId) render();
    return;
  }
  if (b.dataset.act === 'close') { shut(); return; }
  if (b.dataset.act === 'cookie-ok' || b.dataset.act === 'cookie-necessary') {
    try { localStorage.setItem('uh-cookie-ok', b.dataset.act === 'cookie-ok' ? 'all' : 'necessary'); } catch { /* приватный режим */ }
    $('#cookie-bar')?.setAttribute('hidden', '');
  }
});
const onJetskiInput = e => { if (e.target.closest('[data-jetski-booking]')) window.uhJetski?.handleInput(); };
document.addEventListener('input', onJetskiInput);
document.addEventListener('change', onJetskiInput);
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id !== 'merch-checkout' && f.id !== 'jetski-booking') return;
  e.preventDefault();
  try {
    if (f.id === 'merch-checkout') submitMerchReservation(f);
    else window.uhJetski?.handleSubmit(f);
  } catch (err) {
    const box = f.querySelector('.error');
    if (box) box.textContent = err.message; else toast(err.message);
  }
});
function applyShellI18n() {
  const textKeys = ['headerPurpose', 'footerNote'];
  for (const key of textKeys) {
    const el = document.querySelector(`[data-i18n="${key}"]`);
    if (el) el.textContent = uhT(key);
  }
  const navKeys = {trips:'navTrips', events:'navEvents', jetski:'navJetski', about:'navAbout', merch:'navMerch', partners:'navPartners', reviews:'navReviews'};
  for (const [tab, key] of Object.entries(navKeys)) {
    const btn = document.querySelector(`header nav button[data-tab="${tab}"]`);
    if (btn) btn.textContent = uhT(key);
  }
  const cookieOk = document.querySelector('[data-act="cookie-ok"]');
  if (cookieOk) cookieOk.textContent = uhT('cookieOk');
  const cookieNecessary = document.querySelector('[data-act="cookie-necessary"]');
  if (cookieNecessary) cookieNecessary.textContent = uhT('cookieNecessary');
}
window.addEventListener('popstate', () => {
  const was = openId;
  openId = null;
  shut();
  applySpaRoute();
  if (was && !openId && !location.hash) { returnHome(was); return; }
  render();
  if (openId) window.scrollTo(0, 0);
});
async function loadJson(url, fallback) {
  try {
    const res = await fetch(url, {credentials: 'same-origin'});
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return fallback;
  }
}
async function init() {
  applyShellI18n();
  applySpaRoute();
  // Данные с сервера, а если его нет — стартовые JSON из папки сайта.
  // Статичная сборка (превью без сервера) помечена <meta name="uh-data" content="static"> и сразу берёт JSON.
  const isStatic = document.querySelector('meta[name="uh-data"]')?.getAttribute('content') === 'static';
  const fromApi = (url, file) => (isStatic ? loadJson(file, []) : loadJson(url, null).then(list => list || loadJson(file, [])));
  [catalog, merchItems] = await Promise.all([fromApi('/api/catalog', 'catalog.json'), fromApi('/api/merch', 'merch.json')]);
  loadMerchCart();
  render();
  const cookieBar = $('#cookie-bar');
  if (cookieBar) {
    try { if (!localStorage.getItem('uh-cookie-ok')) cookieBar.removeAttribute('hidden'); } catch { cookieBar.removeAttribute('hidden'); }
  }
}
window.uhEscape = safe;
window.uhMoney = money;
window.uhFind = productById;
window.uhImgSrc = imgSrc;
window.uhModal = modal;
window.uhToast = toast;
window.uhRender = render;
init();
